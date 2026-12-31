"""등기부등본 PDF 텍스트 추출·한글 OCR(RapidOCR)·등기부 파싱·비동기 작업 상태 헬퍼.

[2026.12.27.4] 1단계 소스 정리 — app.py에서 분리(동작·응답·캐시 키·전역 상태 동일).
  · OCR 엔진/진단: RapidOCR(PP-OCRv5 Korean) · 엔진은 data/ocr_models/ 내장 ONNX 사용
  · 등기부 파싱: 갑구·을구 권리 요약, 민간임대주택 부기등기 감지(_reg_private_rental)
  · 비동기 작업표: _REGISTRY_JOBS (TTL 10분, 메모리)
라우트(@app.get("/api/ocr_diag")·등기부 PDF 업로드/상태 API)는 app.py에 그대로 둔다.
app.py 쪽 공용 헬퍼(DB 접근·_now_iso·_row_to_listing 등)는 호출 시점에 _app()으로 참조해
순환 import를 피한다.
"""
import io
import json
import math
import os
import re
import sys
import threading
import time
import uuid

import supabase_store

_reg_threading = threading  # app.py 라우트가 그대로 쓰는 별칭
_reg_uuid = uuid


def _app():
    """app.py 모듈(호출 시점 참조) — 순환 import 방지."""
    m = sys.modules.get("app")
    if m is not None:
        return m
    import app as m
    return m


# ── 등기부 PDF OCR (이미지 조각 PDF 자동 전환) ─────────────────────────────────
OCR_MAX_PAGES = 6
# 512MB 컨테이너(Cloudtype 프리티어)에서 4쪽 원본이 OOM 없이 통과하도록 렌더 해상도를 낮췄다(180→150 DPI).
OCR_DPI = 150
# 렌더 이미지의 최대 변(px) 상한 — 큰 페이지는 이 이하로 다시 렌더해 메모리 폭증을 막는다.
OCR_MAX_SIDE = 2000
# 검출(det) 입력의 긴 변 상한 — 이 모델의 메모리 피크를 좌우한다(1400 → 1150: 피크 495 → 390MB).
OCR_DET_LIMIT_SIDE = 1150
OCR_DET_THRESH = 0.3
OCR_DET_BOX_THRESH = 0.4
# 인식(rec) 배치 크기 — 배치는 그 배치에서 가장 긴 줄의 가로세로비에 맞춰 너비가 늘어나므로(예: 1200x30 → 48x1920),
# 폭이 넓은 줄이 여러 장 한 배치에 묶이면 메모리가 배수로 늘어난다. 1장씩 처리.
OCR_REC_BATCH_NUM = 1
# onnxruntime CPU 메모리 아레나 — False면 호출마다 malloc/free(피크 낮음), True면 재사용 풀(측정 시 피크 더 높았음 555MB)
OCR_ENABLE_CPU_MEM_ARENA = False
_OCR_ENGINE = None
_OCR_LOCK = None
# 마지막 _pdf_extract_text_auto 실행 때 OCR이 실패한 이유(비민감 진단용, 최대 160자)
_PDF_LAST_OCR_ERR = ""
# 마지막 OCR 실행 상세(비민감): 페이지별 예외·반환 형식·단계·RSS 요약만 담는다(원문 글자·개인정보 없음).
_PDF_LAST_OCR_DIAG = {}
_OCR_DIAG_FILE = "/tmp/bibi_ocr_last.json"
_OCR_RUN_LOCK = None
# 셀프테스트용 합성 한글 문구와 1비트 PNG(1489x2105, 개인정보 없는 테스트 그림 2줄)
OCR_SELFTEST_TEXT = "등기사항전부증명서 테스트"
_OCR_SELFTEST_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAABdEAAAg5AQAAAADC7hGIAAATPklEQVR42u3dwW7jSH7H8V9RTIsHY0zsqYH0rIlgDzkFPs5hMmb6EOxDBIiBvMDmNLPAZFx2"
    "Gtg+7KEfwXkTutGH3psfgRoMEN+W7vSBMihWDkVJpETZ7s6aVG++BLptS5T6o9Kf//pXyV1lnL7U4zzQl3tgx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFj"
    "x44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFj"
    "x44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs/6/tLmr9EEqz5tt5cv+Thj3fjdXu"
    "V83X3D7uvL+GmLlNh7VfGWNM/ODj5omki+Z0w7X61PZzY0zflbq6+Xb7vovR7I9KFU5SIUkqdlzPi798cO2yLzba99wsTLT3MeOcc8XWrbuy44krp8713DHr"
    "jy2u1c+zn9VTl3dvqsayf3anPTOS+UlSKUmalovQyN3zgGk5VLtPnCs3r4Id/3j90L9hh4+ZR7ZTsSu6VrHlRoj3x+WJ3O39tbrYdWaWpftu/8Ulneg+cs5Z"
    "Sc4mTWwcumxHn2tHtl/qpjcl1ia+2fN2d1aVdJ5KUqc4+BhEd/c/tFY2uL1Iu4mwPxe+CUN3f0xUyoeyG2N6qq7KVD6fVN2XsLDPA73uXLtbj33uRyvGmGDg"
    "mGmsX016W/eVEmPnaXfktdlPFIPHTOedLmOlVpLKzXSe6YEcWfymHP5ate1OMVEinWWS1CkOJtKx19+adPMV+zZ4WQ1pj3oDN5OkIunGzgvpq13lWtw8rB7I"
    "ftI/9pDkJXmaLccWxkppLpmsL9TOzTK7njtJmjrn6qFixqwrqfYQKO5ExYkkndj2m3PiNjov2XToeLe9FW72+hOzxsdAaT6w3QUb5bfvq877a+O5CZt6ZvOl"
    "FaGSm8HzTF/GdArvHjnQMEeFJCWR4rtB7DNjjJ/eqMNW6ZVEhdffBYGzzZXnas396a1+OChXI1vf8epYBy4dtt2XSTnOJJep9H1TGRpdPjDJ1K2dlSrQ+4Fj"
    "xjdm6cvzcO4nta4j2Xsv1r/Z7IiMlbEDx3sZt19C0JyaxjqNe/LpslPYzuDPJKXRsPZimV2KJtmHTW0Q3/uE0YY+fi7pm6aO/Mu+AZv2I+eccy6Xct8f5WHZ"
    "9DnPJclmOmh1VFN/etm6Ss42nvFU0rN42HZfDqGbpvpGp037T+5LGmWcdtv20EoyT9I57Z4Xsz5lZN9VTQtLkv5Zkp1r4R836V6YJ3syXnVmWVJ1Avibh2aa"
    "kiQbyr6z3e+CZb5+5NzRVXpYSHm6Y3Q6cQO0+8In8tK/qjqQXQVw0pcmmnl2l+qDpEzDTXls29/5Sr3wKbkK1RTstyY86nmCW+kXSfoguVSyNlpdAx8Ht6f+"
    "H730aa2MlFw3Q49FKmlmfQS4eupcJV1LC9t0B7kWRuHy+riNh7Yv/B9nfRa/jhWXy9uve54gbQaDl5JuVAUKmuma83jwmKl8Tr9rRv9Z0hQFH9U7q+2W9bE9"
    "cnmlm1DmyebbH7SXxtXKdLPsvlOF0bJEuOubvTlzWeFfwItacSSdj5Yji69k8pPVi0pPFMSSlB8W82VFNV2nwWpi9U0puYk0kaJYejlenjmW4kLxwWrA3bwD"
    "x5r2PcGBFFZNI5wpTKTjzRHAYPY89WVvI/i7pppSlkmZ7a2Ug1btm0kHy6Ju+H7VSqEUpaupo/WMR9LzBEkzGRJJSjXZNVNS+0Yy9ZPGTDP8GSpZPIE92D3+"
    "33u7PtVeSk/1+cbj7fbTEkTu+6dgH9o9yfo/FXbqm59WVDQ55k79vZIfFDrjv9RPm2eupaKnFEnTTGlP2vsofQwl43zJM2q7xx/kkr5k+F5z4wdS7d+FCxdW"
    "byKfLH8JRrZHzgR9n8Ik897fWwp0bmwsyc5MEo5sD3cklbiZJurrepKm841Gtk+aPz11S68ta/7EalUyy/mNbFj7uiLZfk2/67n9uHmpX21+djNGfv92x6/E"
    "FJrY5cRZ64RD6VtJMtnOz8ye6jCj/fbL//k453f3sWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07"
    "duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWN/nP3dzrM7m2Yu0vZPP/svt3vQ7vEDj3OdrZhWm2n+/CXEzAe9af30/v0+xMxtexv421R6LV1JumhH"
    "w5VU+MXKb1NpZpXefcp7Nki7X7/X4vdSmsidrULkQkoT5T9VzRm6vHSdvYacJNe7Ae1A9lKS0kqV7EKF7lYb2zmrhQpdnf/UnOHsTT3NrKS5iUeNmcPyJG/a"
    "Tk61SmWVSr937a2x0gepUim/VrlTrVpV9fw4k1Sq1L5cq3XgVCgvo2q5I5KkQiqjSqGS5owqkJJoH67VJbuSVH2dKa+K4nsp/74VDsX3y++qrzOVX78r0zDf"
    "fP+ce/I34d7l5k8T+zKQsYGMTaVD91qKJWMDVcr/1p/x76d/v75Kf15dK+O1e1VLCm2sTOWvlOrtain+w0y/Uqp/PHvZnFHYWDbYi5gp8/NUKv9V0kTKAqOD"
    "zd3WDuSUXITNGdvxNnK8F3EqrRbaT/Sqe3eiuLkv0mz7TRvNXkjSpc3vf9xBZ4MAW2/G2yj2QmeZ3PlBs1PdK/3YqhfW9dfEZTufM/W1RTy4fVZK+vAsmHeq"
    "xp78vWjqnrdSlFVJ64o5Gqvdg0rSm8goWWe7rfjJF8aE69pB1827NE8kFW/sSPbsJ0n2WH4DNZ8ZjXSh9hYZph0gMxveJqkkmeeS9F/KpMMdG4w/pd29OpFk"
    "Mx13wtWdWWnqOg162ny9vAw6u5nY6Hqcdq+jJJWmm5vE323l8cnyhThbGNvsZhJJckFYjmP/GMfX0g/Ndq+FbS7Hshvzb1dpprC1Sp363Uzcf+fS3cHkbhx7"
    "saMk/F2xObieL0uhF5WOWrH9PtZZOs61mrb3Bp4tk7z5ozRb122v2mf828YTJEqHCfjNOjK2vVt/PwvK3h3uJJmzQJJ+vbpUz7b25Bmo3SdS+q1b7rP+dtkz"
    "RWarq5pW/lLY3O1pIh3Eul12AAPaD1aVYKVl5lvWJ5Nsu1L0Z8yMWT3Rv0iTy3Hi/V1rXsz5pqtiPxJa1YdVLH2rSbY6o1tjSiNdq50jWnM2fLfGmFQ7t8oy"
    "zrlqFPvEuUNXSbVPOeVmM65vaM44ci7fm7F2ZxDRJO/X3RK/b5gR7I+9TPSjXim3ptvL51aHPibKRN+pr0Qbxb7wcezb1393tXnO+oYi1XjHve2e+wx4sXn7"
    "xeYZs/YM7H7Yr6TvXORC6Uc/cvqhnTqbM46aHkzStB7XPnHrkehFUxZvzFvUkZb95oVapfthKT8DbMLR292FkqtVxdJJZyIgbp8RZ1ZmvcOn/3plTOu6GcFe"
    "z02ShHE5M1a/WXqvTqJytpwwqOcm0Z/CPbxWK0mxkkJSkicbMzhnzmWqJEVlNJL9oTaLfG0S7y5Rwu5nNBM/AejGsC+MJlX7fjuTdCCrefeedc2bjNTuyz11"
    "V0cmTZxzh8uf/+C/TJ2z/h5/FGq2pnTuyhczZ845NyvcYMfDk88/qDWH1Ht8t5f96qcfvx7Svmsf0PgzZ7VuDwej79wH9HMn5A6/3Jj5kuMdO3bs2LFjx44d"
    "O3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LF/qXaXtH543fvtcvnXud0ve4d+/+p+t3sYMy5pLZd71Vod5/7DGTPQ"
    "mq8Pg+ZmvUTIav3lreP1xs8zY8zQ9sXWqg7t/+3s11++NcbEcp3GtZIGWxDivnZ320uDGOdybay/7F/r1uoER85pT2Km/Zq2lx2oBlul83Psh+sFCetJ9th0"
    "eDTCOoaT8iyv1tebpNb/3a5eHGeSDmfuP/tg0wHWh3qw3U19lPee3bPY3ln1cA8wYryvkl3P+sv7Xs/kj7mK98zeTnY+be5eAqPe03Z/ax7MLrXbU/tjjsRX"
    "D9E+2Nsx8ErSyXpFpb6jim27lBnV/udWYdJa2Nj2+BexpPK32dYdxTj2ut2AtVxvvPsi7fxAkq5tLk0HWK/+E+O9in15aeLO2tGdtyALb1pV29OXA/fZTauf"
    "vElW3eb1zfapoSSdB9Xe5JmydXu+GnAs145uDwTP/qeQFs/Mf+zujp/q2BwsLCKdT6rKv/n+ptS1Xqh9Ld0eSX8s2g39S6Q0aXe/i1DStBw73hcTSVNXH7n1"
    "2tGSOmtEXcZKblqjPd+ZVePEzLetNm29Nc3a0T6sWsu8p6d6/gnVz5Pay1ZSzJ+3KpxWAila5xirZ5Hmj55LeKqxx8ms8gnwyr/5yenWSCp3fyikVlf6D5K5"
    "7jxNs1rsCO1eHHXaVNJVMNs4ddZaVj3WeiHeE1c4Z8eLmfa+F7uWO8uizch299c8Q12r8cMNdxEWGvfot7+NsvWb/85Hgl+9uLXedNAUNHtmf6XrvpuvWuuI"
    "1pG5k6TzzXeoOws7uH2xe0nMVUB/7OzPsEftHgW7Kof1Hcd6uY/2IDZvOjf8oCs/RbmuL6PUZ8WJ27N2T3Tad/NJKweGVi+0XH3fmIG71F77VXR1ZP4pu3+u"
    "KTG/N5Ot2ZmZMf7NGWodxsdOmI8YGk8+x7EP9sck563caJxzrj5ybtjl9zftR806u+1sv/lRzJlzzn0xMVNrsRwMPXzMhpoe+2v8XNvkj36Fh2PZH5EjT9zy"
    "r0cdZrBLwbgvNmTO+R0U7NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixP9XxvzMaAkCCY+FsAAAAAElFTkSuQmCC"
)


_OCR_MODEL_FILES = (
    "ch_PP-OCRv5_det_mobile.onnx",
    "korean_PP-OCRv5_rec_mobile.onnx",
    "ch_ppocr_mobile_v2.0_cls_mobile.onnx",
)
_OCR_MODEL_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "ocr_models")


def _ocr_model_root_dir():
    """RapidOCR 모델은 첫 추론 때 로드된다. Cloudtype 컨테이너는 site-packages(rapidocr/models)가
    읽기 전용이라 pip 기본 경로에는 내려받지 못한다(PermissionError) → 저장소에 함께 둔 모델 폴더를 쓴다.
    모델이 모두 있으면 그 폴더(다운로드 생략), 아니면 쓰기 가능한 /tmp 폴더를 쓴다."""
    try:
        if all(os.path.exists(os.path.join(_OCR_MODEL_DIR, f)) for f in _OCR_MODEL_FILES):
            return _OCR_MODEL_DIR
    except Exception:
        pass
    return "/tmp/bibi_ocr_models"


def _ocr_models_info():
    try:
        d = _ocr_model_root_dir()
    except Exception:
        d = ""
    files = {}
    for f in _OCR_MODEL_FILES:
        try:
            files[f] = os.path.exists(os.path.join(d, f))
        except Exception:
            files[f] = False
    return {"dir": d, "files": files}


def _ocr_engine():
    global _OCR_ENGINE, _OCR_LOCK
    if _OCR_LOCK is None:
        import threading
        _OCR_LOCK = threading.Lock()
    if _OCR_ENGINE is not None:
        return _OCR_ENGINE
    with _OCR_LOCK:
        if _OCR_ENGINE is not None:
            return _OCR_ENGINE
        from rapidocr import RapidOCR
        from rapidocr.utils.typings import LangRec, ModelType, OCRVersion
        # onnxruntime 세션 메모리 절약 — RapidOCR 3.x config는 enable_cpu_mem_arena·intra/inter_op_num_threads를
        # 지원한다(enable_mem_pattern 키는 읽지 않고, 실측으로도 끄면 피크가 오히려 올라 484→522MB라 켜 둔 기본값 유지).
        _OCR_ENGINE = RapidOCR(params={
            "Global.log_level": "error",
            "Global.model_root_dir": _ocr_model_root_dir(),
            "Det.ocr_version": OCRVersion.PPOCRV5,
            "Det.model_type": ModelType.MOBILE,
            "Det.limit_type": "max",
            "Det.limit_side_len": OCR_DET_LIMIT_SIDE,
            "Det.thresh": OCR_DET_THRESH,
            "Det.box_thresh": OCR_DET_BOX_THRESH,
            "Rec.ocr_version": OCRVersion.PPOCRV5,
            "Rec.model_type": ModelType.MOBILE,
            "Rec.lang_type": LangRec.KOREAN,
            "Rec.rec_batch_num": OCR_REC_BATCH_NUM,
            "EngineConfig.onnxruntime.intra_op_num_threads": 1,
            "EngineConfig.onnxruntime.inter_op_num_threads": 1,
            "EngineConfig.onnxruntime.enable_cpu_mem_arena": bool(OCR_ENABLE_CPU_MEM_ARENA),
        })
        return _OCR_ENGINE


def _ocr_rows_from_result(boxes, txts):
    """OCR 조각(박스·글자)을 표의 행 단위로 묶어 줄 순서대로 합친다(등기부 표 파싱용)."""
    items = []
    for b, t in zip(boxes, txts):
        try:
            xs = [float(p[0]) for p in b]
            ys = [float(p[1]) for p in b]
        except Exception:
            continue
        t = str(t or "").strip()
        if not t:
            continue
        items.append({"x0": min(xs), "yc": sum(ys) / len(ys), "h": max(ys) - min(ys), "t": t})
    items.sort(key=lambda it: (it["yc"], it["x0"]))
    rows = []
    for it in items:
        if rows and abs(it["yc"] - rows[-1]["yc"]) <= max(12.0, 0.5 * min(it["h"], rows[-1]["h"])):
            rows[-1]["items"].append(it)
            rows[-1]["yc"] = sum(x["yc"] for x in rows[-1]["items"]) / len(rows[-1]["items"])
        else:
            rows.append({"yc": it["yc"], "h": it["h"], "items": [it]})
    out = []
    for r in rows:
        its = sorted(r["items"], key=lambda x: x["x0"])
        out.append(" ".join(x["t"] for x in its))
    return out


def _ocr_footer_line(page, engine, np):
    """[2026.12.29.6] 등기사항증명서 페이지 하단 '열람일시 : YYYY년MM월DD일 HH시MM분SS초' 전용 보조 OCR.

    본문 OCR(150dpi)은 하단의 작은 축약 글꼴 줄을 숫자로 잘못 읽는 경우가 많다(예: "2026년08월05일 16시50분20초" →
    "009[9 90809702 ["). 하단 영역만 200dpi 로 다시 렌더해 2배 확대한 뒤 OCR 하면 이 줄을 정확히 읽는다.
    하단의 열람일시·발급일시 안내 줄(개인정보 없음)만 대상으로 하고, 날짜·일시가 들어 있는 줄만 반환한다."""
    try:
        import fitz
        rect = page.rect
        # 줄 높이 축이 아주 좁다(세로 ±1~2pt 만 달라도 인식률이 크게 떨어짐) → 하단 열람일시 줄 주변을 여러 높이로 시도한다
        cands = [
            (0.905, 0.938, 0.51), (0.907, 0.936, 0.45), (0.903, 0.940, 0.52),
            (0.900, 0.945, 0.55), (0.909, 0.938, 0.44), (0.902, 0.941, 0.50),
        ]
        best = ""
        for (y0f, y1f, x1f) in cands:
            try:
                clip = fitz.Rect(0, rect.height * y0f, rect.width * x1f, rect.height * y1f)
                pix = page.get_pixmap(dpi=200, clip=clip, alpha=False)
                arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
                bgr = np.repeat(arr[:, :, :1], 3, axis=2).copy() if pix.n == 1 else arr[:, :, :3][:, :, ::-1].copy()
                try:
                    import cv2
                    up = cv2.resize(bgr, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
                except Exception:
                    up = np.repeat(np.repeat(bgr, 2, axis=0), 2, axis=1)
                res = engine(up)
                _boxes, txts, _rt = _ocr_unpack_result(res)
                out = []
                for t in txts:
                    s2 = re.sub(r"\s+", " ", str(t or "")).strip()
                    if not s2:
                        continue
                    if re.search(r"(?:열|일|발)\s*(?:람|림|란|남)\s*(?:일|잎)?\s*시|일\s*[시사]|발급", s2) or re.search(r"(?:19|20)\d{2}\s*년", s2):
                        out.append(s2)
                joined = " ".join(out)[:200]
                if joined and (_reg_dates(joined) or re.search(r"열\s*람|발\s*급", joined)):
                    # 날짜+시각까지 읽힌 결과를 우선 채택
                    if _reg_dates(joined) and ("시" in joined or "분" in joined or ":" in joined or " " in (_reg_dates(joined)[0][1])):
                        return joined
                    if not best:
                        best = joined
            except Exception:
                continue
        return best
    except Exception:
        return ""


def _ocr_clean_text(text):
    t = (text or "").replace("\r", "\n")
    # 표 머리글자가 두 줄로 갈라진 경우 합치기: "[갑\n구 1 (소유권에 관한 사항)" → "[갑구 1 ..."
    t = re.sub(r"\[\s*(갑|을)\s*\n\s*구", lambda m: "[" + m.group(1) + "구", t)
    t = re.sub(r"\[\s*표\s*\n?\s*제\s*\n?\s*부", "[표제부", t)
    t = re.sub(r"\[\s*(갑|을)\s*\n\s*구", lambda m: "[" + m.group(1) + "구", t)
    # 숫자 사이에 끼는 OCR 공백 제거 ("1, 090, 000, 000원" → "1,090,000,000원")
    # [2027.01.01.5] .71 — 쉼표 뒤 같은 줄 공백만 잇는다. 예전에는 줄바꿈·순위번호까지 붙여
    #   "906-1" + "2 일부이전" → "906-12 일부이전", "3 2번강상중…" → "32번강상중…" 으로 갑구 순위가 사라졌다.
    t = re.sub(r"(?<=,)[ \t]+(?=\d)", "", t)
    return t.strip()


def _ocr_rss_mb():
    try:
        with open("/proc/self/status", "r") as fh:
            for line in fh:
                if line.startswith("VmRSS:"):
                    return round(int(line.split()[1]) / 1024.0, 1)
    except Exception:
        pass
    return None


def _ocr_peak_rss_mb():
    """프로세스 수명 최대 상주메모리(VmHWM) — 512MB 한도 여유 판단용 비민감 수치."""
    try:
        with open("/proc/self/status", "r") as fh:
            for line in fh:
                if line.startswith("VmHWM:"):
                    return round(int(line.split()[1]) / 1024.0, 1)
    except Exception:
        pass
    return None


def _ocr_malloc_trim():
    """페이지 처리 후 glibc 힙을 OS에 반납한다(Linux 안전 폴백 · 실패하면 무시)."""
    try:
        import ctypes
        libc = ctypes.CDLL("libc.so.6")
        libc.malloc_trim(0)
    except Exception:
        pass


def _ocr_mem_limit_mb():
    for pth in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            with open(pth, "r") as fh:
                v = fh.read().strip()
            if v and v != "max" and v.isdigit() and int(v) < 10 ** 15:
                return round(int(v) / 1048576.0, 1)
        except Exception:
            continue
    return None


def _ocr_diag_save(d):
    """진행 중 진단을 /tmp에 즉시 기록 — OCR 도중 프로세스가 OOM으로 죽어도 마지막 단계가 남는다."""
    try:
        with open(_OCR_DIAG_FILE, "w") as fh:
            json.dump(d, fh, ensure_ascii=False)
    except Exception:
        pass


def _ocr_diag_load():
    try:
        with open(_OCR_DIAG_FILE, "r") as fh:
            j = json.load(fh)
        return j if isinstance(j, dict) else {}
    except Exception:
        return {}


def _ocr_unpack_result(res):
    """RapidOCR 3.x(RapidOCROutput: .boxes/.txts)와 구버전 튜플/리스트 반환을 모두 (boxes, txts, 타입명)으로 정리."""
    def _as_list(v):
        try:
            return list(v) if v is not None else []
        except Exception:
            return []

    if res is None:
        return [], [], "None"
    if hasattr(res, "boxes") or hasattr(res, "txts"):
        return _as_list(getattr(res, "boxes", None)), _as_list(getattr(res, "txts", None)), type(res).__name__
    seq = res
    # 구형태: (result, elapse) 튜플
    if isinstance(seq, tuple) and len(seq) == 2 and isinstance(seq[1], (int, float)):
        seq = seq[0]
    if hasattr(seq, "boxes") or hasattr(seq, "txts"):
        return _as_list(getattr(seq, "boxes", None)), _as_list(getattr(seq, "txts", None)), type(res).__name__
    boxes, txts = [], []
    try:
        for item in (seq or []):
            if item is None:
                continue
            if isinstance(item, dict):
                bb = item.get("box") or item.get("boxes") or item.get("points")
                tt = item.get("txt") or item.get("text")
            elif isinstance(item, (list, tuple)) and len(item) >= 2:
                bb, tt = item[0], item[1]
            else:
                continue
            if bb is not None and tt is not None:
                boxes.append(bb)
                txts.append(tt)
    except Exception:
        pass
    return boxes, txts, type(res).__name__


def _pdf_ocr_text(raw: bytes, diag=None, progress_cb=None):
    """PDF를 페이지 이미지로 렌더링해 한글 OCR로 읽는다(RapidOCR · PP-OCRv5 Korean). 실패 시 빈 문자열.
    페이지별 예외는 삼키지 않고 diag(page_errs)와 반환 오류 문자열로 남긴다.
    progress_cb(선택): 페이지 시작/완료마다 (done_pages, total_pages)로 호출(작업 상태 표시용)."""
    global _OCR_RUN_LOCK
    if _OCR_RUN_LOCK is None:
        import threading
        _OCR_RUN_LOCK = threading.Lock()

    def _ocr_progress(done, total):
        if progress_cb is None:
            return
        try:
            progress_cb(int(done), int(total))
        except Exception:
            pass

    d = diag if diag is not None else {}
    d["stage"] = "start"
    d["rss_before_mb"] = _ocr_rss_mb()
    d["peak_before_mb"] = _ocr_peak_rss_mb()
    d["mem_limit_mb"] = _ocr_mem_limit_mb()
    d["dpi"] = OCR_DPI
    d["max_side"] = OCR_MAX_SIDE
    _ocr_diag_save(d)
    try:
        import fitz
    except Exception:
        try:
            import pymupdf as fitz
        except Exception:
            return "", "PDF 이미지 렌더링 라이브러리(PyMuPDF)가 없습니다."
    try:
        import numpy as np
    except Exception:
        return "", "OCR용 numpy가 없습니다."
    try:
        engine = _ocr_engine()
    except Exception as e:
        d["stage"] = "engine"
        d["engine_err"] = (type(e).__name__ + ": " + str(e))[:120]
        _ocr_diag_save(d)
        return "", "OCR 엔진을 불러오지 못했습니다: " + str(e)[:80]
    d["stage"] = "open"
    parts = []
    try:
        doc = fitz.open(stream=raw, filetype="pdf")
    except Exception as e:
        d["stage"] = "open_err"
        d["open_err"] = (type(e).__name__ + ": " + str(e))[:120]
        _ocr_diag_save(d)
        return "", "PDF를 열지 못했습니다: " + str(e)[:80]
    page_errs = []
    pages_info = []
    try:
        d["page_count"] = int(doc.page_count)
        n = min(doc.page_count, OCR_MAX_PAGES)
        d["ocr_pages"] = int(n)
        _ocr_progress(0, int(n))
        for i in range(n):
            info = {"i": i + 1}
            pages_info.append(info)
            pix = arr = bgr = res = page = None
            d["stage"] = "ocr_p%d" % (i + 1)
            _ocr_diag_save(d)
            try:
                with _OCR_RUN_LOCK:
                    page = doc.load_page(i)
                    pix = page.get_pixmap(dpi=OCR_DPI, alpha=False)
                    # 최대 변이 OCR_MAX_SIDE를 넘으면 DPI를 낮춰 다시 렌더한다(512MB 컨테이너 메모리 보호).
                    if max(pix.width, pix.height) > OCR_MAX_SIDE:
                        try:
                            dpi2 = max(72, int(OCR_DPI * OCR_MAX_SIDE / float(max(pix.width, pix.height))))
                            pix = None
                            pix = page.get_pixmap(dpi=dpi2, alpha=False)
                        except Exception:
                            pass
                    info["pix"] = "%dx%dx%d" % (pix.width, pix.height, pix.n)
                    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
                    if pix.n == 1:
                        bgr = np.repeat(arr[:, :, :1], 3, axis=2).copy()
                    else:
                        # n==3(BGR 변환) · n==4(알파 버림)
                        bgr = arr[:, :, :3][:, :, ::-1].copy()
                    res = engine(bgr)
                    boxes, txts, rtype = _ocr_unpack_result(res)
                    info["res"] = rtype
                    info["boxes"] = len(boxes)
                    info["txts"] = len(txts)
                    if boxes and txts:
                        rows = _ocr_rows_from_result(boxes, txts)
                        info["rows"] = len(rows)
                        parts.append("\n".join(rows))
                    # [2026.12.29.6] 하단 열람일시 줄 보조 OCR — 본문 OCR이 축약 글꼴을 잘못 읽어도 시각을 확보한다
                    try:
                        foot = _ocr_footer_line(page, engine, np)
                        if foot:
                            info["footer_ocr"] = 1
                            parts.append(foot)
                    except Exception:
                        pass
                    info["rss_mb"] = _ocr_rss_mb()
                    info["peak_rss_mb"] = _ocr_peak_rss_mb()
            except Exception as e:
                msg = "p%d %s: %s" % (i + 1, type(e).__name__, str(e)[:120])
                page_errs.append(msg)
                info["error"] = msg
            finally:
                try:
                    del pix, arr, bgr, res, page
                except Exception:
                    pass
                pix = arr = bgr = res = page = None
                try:
                    import gc as _gc
                    _gc.collect()
                except Exception:
                    pass
                _ocr_malloc_trim()
                d["pages"] = pages_info
                d["page_errs"] = page_errs
                d["peak_rss_mb"] = _ocr_peak_rss_mb()
                _ocr_diag_save(d)
                _ocr_progress(i + 1, int(n))
    finally:
        try:
            doc.close()
        except Exception:
            pass
    d["stage"] = "done"
    d["pages"] = pages_info
    d["page_errs"] = page_errs
    d["rss_after_mb"] = _ocr_rss_mb()
    d["peak_rss_mb"] = _ocr_peak_rss_mb()
    _ocr_diag_save(d)
    text = _ocr_clean_text("\n".join(p for p in parts if p))
    if not text:
        if page_errs:
            return "", ("OCR 페이지 오류: " + "; ".join(page_errs))[:280]
        return "", "OCR로 글자를 읽지 못했습니다."
    return text, ""


def _pdf_extract_text_auto(raw: bytes, progress_cb=None):
    """일반 텍스트 추출 → 0자·너무 짧으면 자동으로 페이지 이미지 OCR로 전환.
    progress_cb(선택)는 OCR로 전환된 경우에만 페이지 진행마다 호출된다.

    반환: (text, mode) — mode: 'text' | 'ocr' | 'none'
    OCR 실패 사유(비민감)는 전역 _PDF_LAST_OCR_ERR(최대 280자)와 _PDF_LAST_OCR_DIAG에 남긴다(기존 호출처 2-튜플 호환).
    """
    global _PDF_LAST_OCR_ERR, _PDF_LAST_OCR_DIAG
    _PDF_LAST_OCR_ERR = ""
    _PDF_LAST_OCR_DIAG = {}
    text = _pdf_extract_text(raw)
    if text and len(text.strip()) >= 40:
        _PDF_LAST_OCR_DIAG = {"stage": "text", "text_len": len(text.strip())}
        _ocr_diag_save(_PDF_LAST_OCR_DIAG)
        return text, "text"
    diag = {}
    ocr_text, ocr_err = _pdf_ocr_text(raw, diag, progress_cb=progress_cb)
    _PDF_LAST_OCR_DIAG = diag
    if ocr_text and len(ocr_text.strip()) >= 40:
        return ocr_text, "ocr"
    if text and len(text.strip()) >= 20:
        return text, "text"
    if ocr_err:
        _PDF_LAST_OCR_ERR = str(ocr_err)[:280]
        try:
            _app().app.logger.warning("registry pdf ocr failed: %s", ocr_err[:240])
        except Exception:
            pass
    elif ocr_text and ocr_text.strip():
        _PDF_LAST_OCR_ERR = ("OCR 인식 글자가 너무 짧습니다(" + str(len(ocr_text.strip())) + "자)")[:280]
    return "", "none"


def _ocr_selftest():
    """개인정보 없는 합성 한글 PDF 1장을 실제 _pdf_extract_text_auto() 파이프라인으로 돌려 결과만 요약한다."""
    out = {
        "expected": OCR_SELFTEST_TEXT,
        "matched": False,
        "mode": "none",
        "text_len": 0,
        "err": "",
        "text_sample": "",
        "sec": None,
        "rss_before_mb": _ocr_rss_mb(),
        "peak_rss_mb": _ocr_peak_rss_mb(),
        "mem_limit_mb": _ocr_mem_limit_mb(),
    }
    t0 = time.time()
    try:
        import base64
        import fitz
    except Exception:
        try:
            import pymupdf as fitz
        except Exception as e:
            out["err"] = "PDF 라이브러리 없음: " + type(e).__name__
            return out
    try:
        png = base64.b64decode(_OCR_SELFTEST_PNG_B64)
        doc = fitz.open()
        page = doc.new_page(width=595, height=842)
        page.insert_image(page.rect, stream=png)
        raw = doc.tobytes()
        doc.close()
    except Exception as e:
        out["err"] = ("합성 PDF 생성 실패: " + type(e).__name__ + ": " + str(e))[:200]
        return out
    try:
        text, mode = _pdf_extract_text_auto(raw)
    except Exception as e:
        out["err"] = ("파이프라인 예외: " + type(e).__name__ + ": " + str(e))[:200]
        out["sec"] = round(time.time() - t0, 1)
        out["diag"] = _PDF_LAST_OCR_DIAG
        return out
    text = text or ""
    out["mode"] = mode
    out["text_len"] = len(text)
    out["err"] = (_PDF_LAST_OCR_ERR or "")[:280]
    out["text_sample"] = text[:140]
    norm = lambda s: re.sub(r"\s+", "", s or "")
    out["matched"] = bool(norm(OCR_SELFTEST_TEXT) in norm(text))
    out["sec"] = round(time.time() - t0, 1)
    out["rss_after_mb"] = _ocr_rss_mb()
    out["peak_rss_mb"] = _ocr_peak_rss_mb()
    out["diag"] = _PDF_LAST_OCR_DIAG
    return out


# ─────────────────────────────────────────────────────────────
# 📄 매물 등기부등본 PDF 자동 분석 (인터넷등기소 등기사항증명서 PDF)
# ─────────────────────────────────────────────────────────────
REGISTRY_PDF_MAX_BYTES = 10 * 1024 * 1024

REG_CAUTION_PATTERNS = [
    ("가압류", r"가압류"),
    ("가처분", r"가처분"),
    ("경매", r"경매"),
    ("신탁", r"신탁"),
    ("예고등기", r"예고등기"),
    ("소유권이전청구권", r"소유권이전청구권"),
    ("가등기", r"가등기"),
    ("압류", r"압류"),
    ("등기명령", r"등기명령"),
]

REG_OTHER_RIGHT_TYPES = ["전세권", "임차권", "지상권", "지역권", "분묘기지권", "법정지상권", "유치권"]


def _pdf_extract_text_naive(raw: bytes) -> str:
    """pypdf·fitz가 모두 없을 때 쓰는 최소 순수 파이썬 PDF 텍스트 추출기(FlateDecode + ToUnicode CMap)."""
    import zlib
    chunks = []
    for m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", raw, re.S):
        data = m.group(1)
        try:
            data = zlib.decompress(data)
        except Exception:
            pass
        chunks.append(data)
    cmap = {}
    code_bytes = 0
    for data in chunks:
        try:
            txt = data.decode("latin-1", "ignore")
        except Exception:
            continue
        if "beginbfchar" not in txt and "beginbfrange" not in txt:
            continue
        for blk in re.findall(r"beginbfchar(.*?)endbfchar", txt, re.S):
            for a, b in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
                try:
                    cmap[int(a, 16)] = bytes.fromhex(b).decode("utf-16-be", "ignore")
                    code_bytes = max(code_bytes, len(a) // 2)
                except Exception:
                    pass
        for blk in re.findall(r"beginbfrange(.*?)endbfrange", txt, re.S):
            for lo, hi, dst in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
                try:
                    a, b, d0 = int(lo, 16), int(hi, 16), int(dst, 16)
                    code_bytes = max(code_bytes, len(lo) // 2)
                    for k in range(a, min(b, a + 512) + 1):
                        cmap[k] = chr(d0 + (k - a))
                except Exception:
                    pass
    code_bytes = code_bytes or 2

    def decode_hex(hx: str) -> str:
        hx = re.sub(r"[^0-9A-Fa-f]", "", hx)
        if not hx:
            return ""
        if len(hx) % 2:
            hx += "0"
        if cmap:
            step = code_bytes * 2
            out = []
            for i in range(0, len(hx) - step + 1, step):
                code = int(hx[i:i + step], 16)
                out.append(cmap.get(code, ""))
            joined = "".join(out)
            if joined:
                return joined
        try:
            b = bytes.fromhex(hx)
            if b.startswith(b"\xfe\xff"):
                return b[2:].decode("utf-16-be", "ignore")
            if len(b) % 2 == 0 and b and b[0] == 0:
                return b.decode("utf-16-be", "ignore")
            return b.decode("utf-8", "ignore")
        except Exception:
            return ""

    def decode_lit(s: str) -> str:
        esc = {"n": "\n", "r": "", "t": " ", "b": "", "f": "", "(": "(", ")": ")", "\\": "\\"}
        return re.sub(r"\\([nrtbf()\\])", lambda mm: esc.get(mm.group(1), mm.group(1)), s)

    pieces = []
    for data in chunks:
        try:
            txt = data.decode("latin-1", "ignore")
        except Exception:
            continue
        if "Tj" not in txt and "TJ" not in txt:
            continue
        for m in re.finditer(r"(\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>)\s*Tj|\[(.*?)\]\s*TJ", txt, re.S):
            if m.group(1):
                tok = m.group(1)
                if tok.startswith("<"):
                    pieces.append(decode_hex(tok))
                else:
                    pieces.append(decode_lit(tok[1:-1]))
            else:
                arr = m.group(2) or ""
                buf = []
                for tm in re.finditer(r"\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>", arr):
                    tok = tm.group(0)
                    if tok.startswith("<"):
                        buf.append(decode_hex(tok))
                    else:
                        buf.append(decode_lit(tok[1:-1]))
                pieces.append("".join(buf))
    text = "".join(pieces).replace("\x00", "")
    return re.sub(r"[ \t]+", " ", text).strip()


def _pdf_extract_text(raw: bytes) -> str:
    """등기부 PDF에서 글자를 뽑는다. pypdf → pymupdf(fitz) → 최소 순수 파이썬 폴백 순서."""
    errors = []
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(raw))
        parts = []
        for pg in reader.pages[:20]:
            try:
                parts.append(pg.extract_text() or "")
            except Exception as e:
                errors.append(f"pypdf page: {e}")
        text = "\n".join(parts).strip()
        if text:
            return text
    except Exception as e:
        errors.append(f"pypdf: {e}")
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(stream=raw, filetype="pdf")
        parts = []
        for i in range(min(doc.page_count, 20)):
            parts.append(doc.load_page(i).get_text() or "")
        doc.close()
        text = "\n".join(parts).strip()
        if text:
            return text
    except Exception as e:
        errors.append(f"fitz: {e}")
    try:
        text = _pdf_extract_text_naive(raw)
        if text:
            return text
    except Exception as e:
        errors.append(f"naive: {e}")
    if errors:
        try:
            _app().app.logger.warning("registry pdf text extraction failed: %s", "; ".join(errors)[:300])
        except Exception:
            pass
    return ""


def _reg_dates(text):
    out = []
    if not text:
        return out
    for m in re.finditer(r"((?:19|20)\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:\s*(\d{1,2})\s*(?::|시)\s*(\d{1,2})\s*분?)?", text):
        y, mo, d, hh, mm = m.groups()
        iso = f"{int(y):04d}-{int(mo):02d}-{int(d):02d}"
        if hh and mm:
            iso += f" {int(hh):02d}:{int(mm):02d}"
        out.append((m.start(), iso))
    for m in re.finditer(r"(?<!\d)((?:19|20)\d{2})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})(?!\d)(?:\s+(\d{1,2}):(\d{2}))?", text):
        y, mo, d, hh, mm = m.groups()
        if any(abs(p - m.start()) < 3 for p, _ in out):
            continue
        iso = f"{int(y):04d}-{int(mo):02d}-{int(d):02d}"
        if hh and mm:
            iso += f" {int(hh):02d}:{int(mm):02d}"
        out.append((m.start(), iso))
    out.sort()
    return out


def _reg_split_sections(text):
    """[2026.12.29.6] 갑구·을구 구분 탐지 — OCR 오타(올구·을ㄱ·각구·릉1 구1 등)와 줄 길이 차이를 허용한다.
    제목이 깨졌어도 보조 문구('소유권에 관한 사항'·'소유권 이외의 권리에 관한 사항')로 구분을 찾는다."""
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in (text or "").replace("\r", "\n").split("\n")]
    idx = {}
    for i, ln in enumerate(lines):
        if not ln or len(ln) > 90:
            continue
        compact = re.sub(r"\s+", "", ln)
        core = compact.strip("【】[]()（）")
        is_gap_title = (("갑구" in compact) or core.startswith("갑구") or re.match(r"^\W*[갑각압]\s*[구ㄱ1]", compact) is not None)
        if "gap" not in idx and is_gap_title and (
            "소유권" in compact or "소유권에관한사항" in compact or core.startswith(("갑구", "갑")) or len(core) <= 8
        ):
            idx["gap"] = i
        is_eul_title = (("을구" in compact) or core.startswith("을구") or re.match(r"^\W*[을올울릉옳]\s*[구ㄱ1]", compact) is not None)
        if "eul" not in idx and (
            (is_eul_title and ("소유권" in compact or "권리" in compact or core.startswith(("을구", "을")) or len(core) <= 8))
            or "소유권이외의권리" in compact or "소유권외의권리" in compact or "권리에관한사항" in compact
        ):
            idx["eul"] = i
    out = {"gap": "", "eul": "", "all": "\n".join(lines), "found": False}
    if not idx:
        return out
    out["found"] = True
    order = sorted((v, k) for k, v in idx.items())
    for pos, (i, k) in enumerate(order):
        end = order[pos + 1][0] if pos + 1 < len(order) else len(lines)
        out[k] = "\n".join(lines[i + 1:end])
    return out


def _reg_entries(block):
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in (block or "").split("\n")]
    lines = [ln for ln in lines if ln]
    entries = []
    cur = None
    for ln in lines:
        if re.match(r"^순위\s*번호", ln):
            continue
        if re.match(r"^(?:열람|발급)\s*일시", ln):
            if cur:
                entries.append(cur)
            cur = None
            continue
        m = re.match(r"^(\d{1,3})\s+(?=\S)", ln)
        if m:
            if cur:
                entries.append(cur)
            cur = {"rank": m.group(1), "text": ln[m.end():].strip()}
        else:
            if cur is not None:
                cur["text"] += "\n" + ln
            else:
                entries.append({"rank": "", "text": ln})
    if cur:
        entries.append(cur)
    return entries


def _reg_clean_name(s):
    s = str(s or "")
    s = re.split(r"\s{2,}|\n|채무자|채권최고액|공동담보|단독|지분|주소|순위", s)[0]
    s = re.sub(r"[(){}\[\]]", " ", s)
    s = re.sub(r"[:：]", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" ,·-")
    return s[:40]


def _reg_is_cancel_entry(e):
    t = (e.get("text") or "").strip()
    if re.match(r"^(?:등기)?말소(?:\s|$)", t):
        return True
    # [2027.01.01.5] .71 — 등기목적 칸이 "1번전세권설정등기 … 말소 제51449호 해지"처럼 OCR된 말소 등기
    #   (실제 등기부: 등기목적 = '1번전세권설정등기 말소'). 이 항목이 을구 유효 권리에서 전세권을 뺀다.
    if re.search(r"\d{1,3}\s*번[\s\S]{0,80}?말소(?:\s|$|\n)", t) and not re.search(r"^(?:근저당권|전세권|지상권|임차권)설정\s", t):
        return True
    return False


def _reg_purpose(e):
    t = (e.get("text") or "").strip()
    return t.split(" ", 1)[0] if t else ""


def _reg_mark_cancelled(entries):
    cancelled_ranks = set()
    for i, e in enumerate(entries):
        t = e.get("text") or ""
        if _reg_is_cancel_entry(e):
            ref = re.search(r"(\d{1,3})\s*번", t)
            if ref:
                cancelled_ranks.add(ref.group(1))
            else:
                j = i - 1
                while j >= 0 and _reg_is_cancel_entry(entries[j]):
                    j -= 1
                if j >= 0 and entries[j].get("rank"):
                    cancelled_ranks.add(entries[j]["rank"])
    for e in entries:
        e["cancelled"] = bool(e.get("rank")) and e.get("rank") in cancelled_ranks
    return entries


def _reg_owner_cause(txt):
    """[2026.12.27.11] 갑구 소유권 변동 원인(매매·증여·상속·신축)과 그 원인 연월일.
    세금 계산(세금 계산 탭)의 이월과세·보유기간 자동 반영에 쓴다."""
    t = str(txt or "")
    best = None
    for kw in ("매매", "증여", "상속", "신축", "원시취득"):
        i = t.find(kw)
        if i >= 0 and (best is None or i < best[0]):
            best = (i, kw)
    if not best:
        return "", ""
    kw = best[1]
    cause = "신축" if kw in ("신축", "원시취득") else kw
    before = t[:best[0]]
    ds = _reg_dates(before)
    cause_date = ds[-1][1][:10] if ds else ""
    return cause, cause_date


def _reg_owner_price(txt):
    """[2026.12.27.11] 갑구 소유권 변동 문구에 거래가액이 적혀 있으면 금액(원)을 뽑는다."""
    t = str(txt or "")
    pats = (
        r"거래가액\s*(?:금)?\s*([\d,]{4,})\s*원",
        r"매매(?:대금|가액)\s*(?:금)?\s*([\d,]{4,})\s*원",
        r"증여(?:재산)?가액\s*(?:금)?\s*([\d,]{4,})\s*원",
        r"금\s*([\d,]{5,})\s*원",
    )
    for pat in pats:
        m = re.search(pat, t)
        if not m:
            continue
        digits = re.sub(r"\D", "", m.group(1))
        if digits:
            return int(digits), re.sub(r"\s+", " ", m.group(0)).strip()
    return None, ""


# ── [2027.01.01.5] .71 — 갑구 소유자·공유자 이름·주민번호·지분·부분이전 파싱 헬퍼 ─────────────
_REG_NAME_STOP = {
    "지분", "분의", "일부", "이전", "등기", "전산", "매매", "증여", "상속", "신축", "원시취득",
    "소유자", "공유자", "권리자", "기타", "사항", "주소", "부산", "서울", "대구", "인천", "광주",
    "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주",
    "아파트", "빌라", "주택", "상가", "토지", "건물", "전세권", "근저당권", "소유권", "재산", "세액", "가액",
}


def _reg_valid_name(nm):
    nm = str(nm or "").strip()
    if not (2 <= len(nm) <= 5) or not re.fullmatch(r"[가-힣]{2,5}", nm):
        return ""
    if nm in _REG_NAME_STOP:
        return ""
    return nm


def _reg_owner_name(txt):
    """소유자/공유자 이름 — ① 주민번호 마스킹 앞 이름 ② '소유자/공유자 [지분 N분의 M] 이름' ③ 등기원인 뒤 이름."""
    t = str(txt or "")
    m = re.search(r"([가-힣]{2,5})\s*\d{6}\s*[-–]\s*\*{2,}", t)
    if m and _reg_valid_name(m.group(1)):
        return m.group(1)
    for m in re.finditer(r"(?:소유자|공유자)\s*[:：]?\s*(?:지분\s*\d+\s*(?:/\s*\d+|분\s*의\s*\d+)\s*)?([가-힣]{2,5})", t):
        nm = _reg_valid_name(m.group(1))
        if nm:
            return nm
    for m in re.finditer(r"(?:증여|매매|상속|신축|보존)\s*([가-힣]{2,5})", t):
        nm = _reg_valid_name(m.group(1))
        if nm:
            return nm
    for ln in t.split("\n"):
        nm = _reg_valid_name(ln.strip(" ,·-"))
        if nm:
            return nm
    return ""


def _reg_id_number(txt):
    """마스킹된 주민등록번호('741222-******') — 이름 바로 뒤에 붙은 것만 인정한다."""
    t = str(txt or "")
    m = re.search(r"(\d{6})\s*[-–]\s*\*{2,}", t)
    if not m:
        return "", ""
    if not re.search(r"[가-힣]\s*$", t[:m.start()]):
        return "", ""
    return m.group(1) + "-" + "*" * 6, m.group(1)


def _reg_share_fraction(txt):
    """공유자 지분 — '지분 233/866' 또는 '지분 866분의 233'(분모 먼저) → (분자, 분모).
    [2027.01.01.5] .71 — 'N번 X 지분 A분의 B 중 …' 이전 표기의 이전자 지분(앞쪽)을 피하고
    권리자 칼럼의 '공유자 지분 …'을 우선으로 읽는다."""
    t = str(txt or "")
    # 이전자 지분 표기('1번 홍길동 지분 2분의 2')를 먼저 지운다 — 합계 표기가 아니다
    t_clean = re.sub(r"\d{1,3}\s*번\s*[가-힣]{0,5}\s*지분\s*[0-9]+\s*(?:분\s*의\s*[0-9]+|/\s*[0-9]+)\s*(?:중|에서)?", " ", t)
    cand = []
    m = re.search(r"공유자?\s*지분\s*([0-9]+)\s*/\s*([0-9]+)", t_clean)
    if m:
        a, b = int(m.group(1)), int(m.group(2))
        if b > 0:
            cand.append((a, b))
    m = re.search(r"공유자?\s*지분\s*([0-9]+)\s*분\s*의\s*([0-9]+)", t_clean)
    if m:
        den, num = int(m.group(1)), int(m.group(2))
        if den > 0:
            cand.append((num, den))
    if cand:
        return cand[0]
    m = re.search(r"지분\s*([0-9]+)\s*/\s*([0-9]+)", t_clean)
    if m:
        a, b = int(m.group(1)), int(m.group(2))
        return (a, b) if b > 0 else None
    m = re.search(r"지분\s*([0-9]+)\s*분\s*의\s*([0-9]+)", t_clean)
    if m:
        den, num = int(m.group(1)), int(m.group(2))
        return (num, den) if den > 0 else None
    return None


def _reg_transfer_info(txt):
    """'2번강상중지분866분의466 중 … 일부(866분의233)이전' — 이전해 준 순위·이름과 일부 지분."""
    t = str(txt or "")
    out = {}
    m = re.search(r"(\d{1,3})\s*번\s*([가-힣]{2,5})?\s*지분\s*([0-9]+)\s*분\s*의\s*([0-9]+)", t)
    if m:
        out["from_rank"] = m.group(1)
        if m.group(2) and _reg_valid_name(m.group(2)):
            out["from_name"] = m.group(2)
        out["from_share"] = (int(m.group(4)), int(m.group(3)))
    mp = re.search(r"일부\s*\(\s*([0-9]+)\s*분\s*의\s*([0-9]+)\s*\)", t)
    if mp:
        out["part"] = (int(mp.group(2)), int(mp.group(1)))
    return out


def _reg_parse_owners(block):
    """[2027.01.01.5] .71 — 갑구 소유자·공유자 전원 추출 + '~중 일부(~분의 ~)이전' 지분 차감 추적.

    · '지분 866분의 233'(분모 먼저) · '지분 233/866'(분자/분모) 모두 인식
    · 'N번 X 지분 A분의 B 중 일부(A분의 C)이전' → X의 잔여 지분에서 C를 빼고 새 공유자에게 C를 준다
    · 순위 참조가 없는 '일부이전'(예: 1977년 강대우 → 강상중 466/866)은 현재 지분이 가장 큰 이전자(최초 소유자)에서 뺀다
    · 분모가 다른 지분은 최소공배수로 맞춰 계산하고, 결과 share 는 잔여 지분(예: 200/866)·share_pct 를 싣는다
    """
    entries = _reg_mark_cancelled(_reg_entries(block))
    recs = []
    for e in entries:
        txt = e.get("text") or ""
        if e.get("cancelled"):
            continue
        if "소유자" not in txt and "공유자" not in txt:
            continue
        name = _reg_owner_name(txt)
        if not name:
            continue
        ds = _reg_dates(txt)
        cause, cause_date = _reg_owner_cause(txt)
        price, price_text = _reg_owner_price(txt)
        id_no, id_prefix = _reg_id_number(txt)
        frac = _reg_share_fraction(txt)
        tr = _reg_transfer_info(txt)
        recs.append({
            "rank": e.get("rank") or "", "name": name, "id_no": id_no, "id_prefix": id_prefix,
            "share_frac": frac, "transfer": tr, "is_share": ("공유자" in txt) or bool(frac),
            "registered_at": ds[0][1][:10] if ds else "",
            "changed_at": (cause_date or (ds[0][1][:10] if ds else "")),
            "cause": cause, "cause_date": cause_date, "price": price, "price_text": price_text,
            "_txt": txt,
        })
    # 공통 분모 — 지분·이전 표기에 나온 모든 분모의 최소공배수 (초기 단독소유 1/1 포함)
    dens = [1]
    for r in recs:
        if r["share_frac"]:
            dens.append(r["share_frac"][1])
        tr = r["transfer"] or {}
        if tr.get("from_share"):
            dens.append(tr["from_share"][1])
        if tr.get("part"):
            dens.append(tr["part"][1])
    common = 1
    for d in dens:
        common = common * d // math.gcd(common, d)

    def to_common(frac):
        n, d = frac
        if not d:
            return 0
        if (n * common) % d != 0:
            return int(round(n * common / d))
        return (n * common) // d

    bal = {}
    warns = []
    for i, r in enumerate(recs):
        own_num = to_common(r["share_frac"]) if r["share_frac"] else None
        tr = r["transfer"] or {}
        part_num = to_common(tr["part"]) if tr.get("part") else None
        txt_i = ""
        txt_c = re.sub(r"\s+", "", r.get("_txt") or "")
        is_partial = bool(tr.get("from_rank") or tr.get("from_name") or part_num is not None
                          or re.search(r"중일부|일부이전|일부\(\d+분의", txt_c))
        if not is_partial:
            if r["is_share"] or own_num is not None:
                # 이전 표기가 없는 공유자 지분 — 기존 소유자 잔여 지분은 그대로 두고 새 지분만 더한다
                bal[i] = own_num if own_num is not None else 0
            else:
                # 단독 소유권 이전·보존(지분·이전 표기 없음) — 이전 소유자 지분 0, 새 소유자 전체
                for j in list(bal.keys()):
                    bal[j] = 0
                bal[i] = common
            continue
        src = None
        if tr.get("from_rank"):
            for j, rr in enumerate(recs[:i]):
                if rr["rank"] == tr["from_rank"]:
                    src = j
                    break
        if src is None and tr.get("from_name"):
            for j, rr in enumerate(recs[:i]):
                if rr["name"] == tr["from_name"]:
                    src = j
                    break
        if src is None:
            cands = [(j, bal.get(j, 0)) for j in range(i) if j in bal]
            if cands:
                src = max(cands, key=lambda x: (x[1], -x[0]))[0]
        if part_num is None:
            part_num = own_num if own_num is not None else 0
        if src is None or src not in bal:
            bal[i] = own_num if own_num is not None else 0
            continue
        if part_num > bal.get(src, 0):
            warns.append("%s → %s 이전 지분(%d/%d)이 이전자 잔여 지분을 넘어 원문 확인 필요" % (recs[src]["name"], r["name"], part_num, common))
            part_num = max(0, bal.get(src, 0))
        bal[src] = bal.get(src, 0) - part_num
        bal[i] = own_num if own_num is not None else part_num

    owners = []
    for i, r in enumerate(recs):
        res_num = bal.get(i, 0)
        share = "1/1" if res_num == common else ("%d/%d" % (res_num, common))
        pct = round(res_num / common * 100.0, 2) if common else 0.0
        tr = r["transfer"] or {}
        owners.append({
            "name": r["name"],
            "id_no": r["id_no"], "id_prefix": r["id_prefix"],
            "changed_at": r["changed_at"], "registered_at": r["registered_at"],
            "share": share, "share_num": res_num, "share_den": common, "share_pct": pct,
            "rank": r["rank"], "is_share": r["is_share"],
            "cause": r["cause"], "cause_date": r["cause_date"],
            "price": r["price"], "price_text": r["price_text"],
            "transfer_from_rank": tr.get("from_rank") or "", "transfer_from_name": tr.get("from_name") or "",
        })
    for w in warns:
        for o in owners:
            o.setdefault("warnings", []).append(w)
    return owners


def _reg_collect_cautions(entries):
    out = []
    seen = set()
    for e in entries:
        if _reg_is_cancel_entry(e):
            continue
        t = e.get("text") or ""
        hits = [typ for typ, pat in REG_CAUTION_PATTERNS if re.search(pat, t)]
        if "가압류" in hits and "압류" in hits:
            hits.remove("압류")
        if "가등기" in hits and "소유권이전청구권" in hits:
            hits.remove("가등기")
        if not hits:
            continue
        ds = _reg_dates(t)
        for typ in hits:
            key = (typ, e.get("rank") or "", t[:60])
            if key in seen:
                continue
            seen.add(key)
            out.append({
                "type": typ,
                "rank": e.get("rank") or "",
                "date": ds[0][1][:10] if ds else "",
                "detail": re.sub(r"\s+", " ", t)[:140],
                "cancelled": bool(e.get("cancelled")),
            })
    return out


def _reg_collect_mortgages(entries):
    out = []
    for e in entries:
        if _reg_is_cancel_entry(e):
            continue
        t = e.get("text") or ""
        if "근저당권" not in t and "저당권" not in t:
            continue
        mc = re.search(r"채권최고액\s*(?:금)?\s*([\d,]+)\s*원", t) or re.search(r"금\s*([\d,]{3,})\s*원", t)
        amt = 0
        amt_txt = ""
        if mc:
            digits = re.sub(r"\D", "", mc.group(1))
            amt = int(digits) if digits else 0
            amt_txt = re.sub(r"\s+", " ", mc.group(0)).strip()
        creditor = ""
        mcr = re.search(r"채권자\s*[:：]?\s*([^\n]{1,60})", t)
        if mcr:
            creditor = _reg_clean_name(mcr.group(1))
        ds = _reg_dates(t)
        out.append({
            "rank": e.get("rank") or "",
            "creditor": creditor,
            "max_claim": amt,
            "max_claim_text": amt_txt,
            "date": ds[0][1][:10] if ds else "",
            "joint": "공동담보" in t,
            "detail": re.sub(r"\s+", " ", t)[:160],
            "cancelled": bool(e.get("cancelled")),
        })
    return out


def _reg_collect_other_rights(entries):
    out = []
    for e in entries:
        if _reg_is_cancel_entry(e):
            continue
        t = e.get("text") or ""
        for typ in REG_OTHER_RIGHT_TYPES:
            if typ in t:
                ds = _reg_dates(t)
                out.append({
                    "type": typ,
                    "rank": e.get("rank") or "",
                    "date": ds[0][1][:10] if ds else "",
                    "detail": re.sub(r"\s+", " ", t)[:140],
                    "cancelled": bool(e.get("cancelled")),
                })
                break
    return out


def _reg_viewed_at(t):
    """[2026.12.29.6] 열람일시·발급일시 — 라벨 OCR 오타(열림·일람·열 람·열람 일 시)와 줄바꿈·공백 차이를 허용하고,
    라벨을 못 찾으면 문서 하단의 '…일 HH시 MM분' 꼴 날짜(열람일시 줄)를 마지막 폴백으로 쓴다."""
    s = str(t or "")
    if not s.strip():
        return ""
    label_re = re.compile(r"(?:열|일|얼|열)\s*(?:람|림|란|남|라)\s*.{0,6}?(?:일|잎|일\s*자)\s*[:：]?\s*[시사]?")
    for m in label_re.finditer(s):
        seg = s[m.start(): m.start() + 120]
        ds = _reg_dates(seg)
        if ds:
            return ds[0][1]
    # 라벨이 깨졌어도 '2026년08월05일 16시50분'처럼 시각(時·分)이 붙은 날짜가 하단에 있으면 열람일시로 본다
    timed = [(pos, iso) for pos, iso in _reg_dates(s) if re.search(r"""[:\s]\d{1,2}[시:]""", s[pos: pos + 30]) or " " in iso]
    if timed:
        tail = [iso for pos, iso in timed if pos >= max(0, len(s) - 400)]
        if tail:
            return tail[-1]
    for m in re.finditer(r"(?:열람|열림|일람)\s*(?:일|일자)\s*[:：]?\s*([^\n]{6,40})", s):
        ds = _reg_dates(m.group(1))
        if ds:
            return ds[0][1]
    return ""


def _reg_property_kind(t):
    head = t[:1500]
    has_b = bool(re.search(r"[\[【]\s*건물\s*[\]】]|건물의\s*표시|건물등기|집합건물", head))
    has_l = bool(re.search(r"[\[【]\s*토지\s*[\]】]|토지의\s*표시|토지등기", head))
    if has_b and has_l:
        return "건물·토지"
    if has_b:
        return "건물"
    if has_l:
        return "토지"
    top = t[:300]
    if "건물" in top:
        return "건물"
    if "토지" in top:
        return "토지"
    return "확인 안 됨"


def _reg_address(t):
    head = t[:6000]
    region_re = re.compile(
        r"((?:서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도|제주도)[^\n]{2,60})"
    )
    m = re.search(r"(?:소재지\s*(?:\(도로명주소\))?|도로명주소)\s*[:：]?\s*([^\n]{4,80})", head)
    if m:
        a = re.sub(r"\s+", " ", m.group(1)).strip(" ,")
        rm = region_re.search(a)
        if rm:
            return re.sub(r"\s+", " ", rm.group(1)).strip()[:80]
    m2 = region_re.search(head)
    if m2:
        return re.sub(r"\s+", " ", m2.group(1)).strip()[:80]
    return ""


def _reg_private_rental(gap_entries, full_text):
    """[2026.12.27.2] 갑구 부기등기에서 민간임대주택·임대사업자 기재를 감지한다.

    기재가 없다고 해서 '민간임대 아님'으로 단정하지 않는다 — 없으면 등기부상 미확인으로 둔다.
    """
    terms = ("민간임대주택", "임대사업자")
    src = gap_entries if gap_entries else _reg_entries(full_text)
    hits = []
    for e in (src or []):
        txt = str(e.get("text") or "")
        found = [term for term in terms if term in txt]
        if not found:
            continue
        hits.append({
            "rank": e.get("rank") or "",
            "terms": found,
            "cancelled": bool(e.get("cancelled")),
            "detail": re.sub(r"\s+", " ", txt)[:180],
        })
    active = [h for h in hits if not h.get("cancelled")]
    if active:
        note = "등기부 갑구 부기등기에 민간임대주택·임대사업자 기재 확인"
    elif hits:
        note = "민간임대주택·임대사업자 기재가 있으나 말소된 것으로 표시됨(원본 대조 필요)"
    else:
        note = "등기부상 기재 미확인"
    return {
        "detected": bool(active),
        "terms": sorted({t for h in active for t in h.get("terms") or []}),
        "matches": hits,
        "note": note,
    }


def parse_registry_text(text: str) -> dict:
    """등기사항증명서 텍스트 → 갑구(소유자·주의 권리)·을구(근저당·전세권 등)·열람일 요약."""
    t = (text or "").replace("\r", "\n")
    t = re.sub(r"[ \t]+", " ", t)
    sec = _reg_split_sections(t)
    warnings = []
    if sec["found"]:
        gap_entries = _reg_mark_cancelled(_reg_entries(sec["gap"])) if sec["gap"] else []
        eul_entries = _reg_mark_cancelled(_reg_entries(sec["eul"])) if sec["eul"] else []
        if not sec["gap"]:
            warnings.append("갑구(소유권) 구분을 찾지 못했습니다.")
        if not sec["eul"]:
            warnings.append("을구(소유권 외의 권리) 구분을 찾지 못했습니다.")
    else:
        gap_entries = []
        eul_entries = []
        warnings.append("갑구·을구 구분을 찾지 못해 전체 본문에서 권리를 추출했습니다.")
    owners = _reg_parse_owners(sec["gap"]) if sec["gap"] else _reg_parse_owners(t)
    if not owners:
        warnings.append("소유자(갑구)를 찾지 못했습니다.")
    # [2027.01.01.5] .71 — 지분 합계 검증(허용 오차 ±0.1%p). 100%가 아니면 단독소유로 폴백하지 않고 빨간 경고
    share_sum_num = sum(int(o.get("share_num") or 0) for o in owners)
    share_common = max([int(o.get("share_den") or 0) for o in owners] or [0])
    share_sum_pct = round(share_sum_num / share_common * 100.0, 2) if share_common else 0.0
    share_ok = bool(owners) and abs(share_sum_pct - 100.0) <= 0.1
    share_warning = ""
    share_sum_text = ("%d/%d" % (share_sum_num, share_common)) if share_common else ""
    if owners and not share_ok:
        share_warning = ("공유 지분 합계가 100%%가 아닙니다(%s · %.2f%%) — 누락·OCR 오류 가능, 등기부 원문의 소유자·지분을 확인하세요."
                         % (share_sum_text, share_sum_pct))
        warnings.append(share_warning)
    cautions = _reg_collect_cautions(gap_entries)
    mortgages = _reg_collect_mortgages(eul_entries)
    others = _reg_collect_other_rights(eul_entries)
    if not sec["found"]:
        cautions = _reg_collect_cautions(_reg_entries(t))
        mortgages = _reg_collect_mortgages(_reg_entries(t))
        others = _reg_collect_other_rights(_reg_entries(t))
    total = sum(int(m.get("max_claim") or 0) for m in mortgages if not m.get("cancelled"))
    owner = owners[0] if owners else {}
    return {
        "owner": owner,
        "owners": owners,
        "owner_count": len(owners),
        "share_sum_text": share_sum_text,
        "share_sum_pct": share_sum_pct,
        "share_ok": share_ok,
        "share_warning": share_warning,
        "cautions": cautions,
        "mortgages": mortgages,
        "max_claim_total": total,
        "other_rights": others,
        "viewed_at": _reg_viewed_at(t),
        "property_kind": _reg_property_kind(t),
        "address": _reg_address(t),
        "private_rental": _reg_private_rental(gap_entries, t),
        "text_chars": len(t.strip()),
        "warnings": warnings,
    }


def _registry_ex_from_row(old):
    raw_ex = old["extra_json"] if hasattr(old, "keys") and "extra_json" in old.keys() else (
        old.get("extra_json") if isinstance(old, dict) else "{}"
    )
    try:
        return json.loads(raw_ex) if isinstance(raw_ex, str) and raw_ex.strip() else (raw_ex if isinstance(raw_ex, dict) else {})
    except Exception:
        return {}


# ── 등기부 PDF 비동기 OCR 작업(핫픽스) ─────────────────────────────────────────
# Cloudtype 앞단 프록시가 30~60초 동기 응답을 끊는 문제 때문에, 업로드 검증만 동기로 끝내고
# 무거운 OCR·파싱·DB 저장은 백그라운드 스레드에서 돌린다. 상태는 메모리에만 TTL 10분 보관.
_REGISTRY_JOBS = {}
_REGISTRY_JOBS_LOCK = _reg_threading.Lock()
_REGISTRY_JOB_TTL_SEC = 600
_REGISTRY_JOB_MAX = 50


def _registry_job_cleanup_locked(now=None):
    now = now if now is not None else time.time()
    try:
        dead = []
        for k, v in _REGISTRY_JOBS.items():
            ts = float((v or {}).get("updated_ts") or (v or {}).get("created_ts") or 0)
            if now - ts > _REGISTRY_JOB_TTL_SEC:
                dead.append(k)
        for k in dead:
            _REGISTRY_JOBS.pop(k, None)
        if len(_REGISTRY_JOBS) > _REGISTRY_JOB_MAX:
            ordered = sorted(_REGISTRY_JOBS.items(), key=lambda kv: (kv[1] or {}).get("created_ts") or 0)
            for k, _v in ordered[: len(_REGISTRY_JOBS) - _REGISTRY_JOB_MAX]:
                _REGISTRY_JOBS.pop(k, None)
    except Exception:
        pass


def _registry_job_public(job):
    """작업 상태 공개 JSON — 완료(done)일 때만 기존 POST와 동일한 result를 담는다."""
    status = job.get("status") or "queued"
    out = {
        "ok": status != "error",
        "job_id": job.get("job_id") or "",
        "status": status,
        "done_pages": int(job.get("done_pages") or 0),
        "total_pages": int(job.get("total_pages") or 0),
        "message": job.get("message") or "",
    }
    if status == "done":
        res = job.get("result") or {}
        out["result"] = res
        out["ok"] = bool(res.get("ok", True))
    elif status == "error":
        out["error"] = job.get("error") or "등기부 분석 중 오류"
    return out


def _registry_slot_of(summary):
    """[2026.12.29.6] 등기부 요약의 property_kind 로 저장 칸(land|building)을 정한다.
    토지 등기부(건물 없음)만 land, 건물·집합건물·확인 불가는 building."""
    k = str((summary or {}).get("property_kind") or "")
    if "토지" in k and "건물" not in k:
        return "land"
    return "building"


def _registry_analyze_and_store(lid, raw, filename, progress_cb=None, conn=None):
    """등기부 PDF 텍스트/OCR 추출 → 파싱 → 원본 저장 → 매물 extra_json 갱신. 기존 동기 POST 응답 본문을 반환.
    [2026.12.29.6] 토지·건물 2슬롯 저장: extra_json.registry_slots = {land, building} 에 각각 보관하고
    최신 요약은 종전 호환을 위해 extra_json.registry 에도 둔다. 같은 칸을 다시 올리면 그 칸만 교체한다."""
    own = conn is None
    if conn is None:
        conn = _app()._get_listings_db()
    try:
        old = supabase_store.get_listing(lid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        if not old:
            raise RuntimeError("매물을 찾을 수 없습니다.")
        ex = _registry_ex_from_row(old)
        prev = ex.get("registry") if isinstance(ex.get("registry"), dict) else {}
        slots_prev = ex.get("registry_slots") if isinstance(ex.get("registry_slots"), dict) else {}
        slots_prev = {k: v for k, v in slots_prev.items() if k in ("land", "building") and isinstance(v, dict)}
        if not slots_prev and isinstance(prev, dict) and prev:
            slots_prev[_registry_slot_of(prev)] = prev
        old_files = {s.get("file_path") for s in slots_prev.values() if isinstance(s, dict) and s.get("file_path")}
        text, extract_mode = _pdf_extract_text_auto(raw, progress_cb=progress_cb)
        parsed = parse_registry_text(text) if text and len(text.strip()) >= 20 else None
        warnings = list(parsed.get("warnings") or []) if parsed else []
        if parsed:
            summary = dict(parsed)
        else:
            summary = {
                "owner": {}, "owners": [], "cautions": [], "mortgages": [], "max_claim_total": 0,
                "other_rights": [], "viewed_at": "", "property_kind": "확인 안 됨", "address": "",
                "text_chars": len((text or "").strip()),
            }
            warnings.append("PDF에서 글자를 읽지 못했습니다(스캔 이미지 PDF이고 OCR로도 글자를 읽지 못했어요). 원본 PDF 보기만 가능합니다.")
        if extract_mode == "ocr":
            warnings.append("글자가 아닌 이미지(조각) PDF라 한글 OCR로 읽었습니다. 숫자·이름이 일부 틀릴 수 있으니 원본과 대조해 주세요.")
        ocr_err_txt = (_PDF_LAST_OCR_ERR or "")[:160]
        if ocr_err_txt and extract_mode != "ocr":
            warnings.append("OCR 진단: " + ocr_err_txt)
        summary["ocr_error"] = ocr_err_txt
        summary["extract_mode"] = extract_mode
        summary["parsed"] = bool(parsed)
        summary["uploaded_at"] = _app()._now_iso()
        summary["file_name"] = str(filename or "registry.pdf")[:120]
        summary["file_size"] = len(raw)
        summary["file_url"] = prev.get("file_url") or ""
        summary["file_path"] = prev.get("file_path") or ""
        if not summary.get("file_name"):
            summary["file_name"] = prev.get("file_name") or ""
        stored_new = False
        if supabase_store.is_enabled():
            try:
                up = supabase_store.upload_listing_registry(lid, raw)
                summary["file_url"] = up.get("url") or ""
                summary["file_path"] = up.get("path") or ""
                stored_new = True
            except Exception as e:
                warnings.append(f"원본 PDF 저장소 업로드 실패(요약은 저장됨): {str(e)[:120]}")
        else:
            warnings.append("로컬 저장 모드에서는 원본 PDF 보관을 지원하지 않아 요약만 저장했습니다.")
        summary["warnings"] = warnings
        slot = _registry_slot_of(summary)
        slots_new = dict(slots_prev)
        slots_new[slot] = summary
        if supabase_store.is_enabled():
            # 교체된 칸의 예전 원본만 삭제(다른 칸이 아직 쓰는 원본은 보존)
            keep_files = {s.get("file_path") for s in slots_new.values() if isinstance(s, dict) and s.get("file_path")}
            for pth in (old_files - keep_files):
                try:
                    supabase_store.delete_listing_registry(pth)
                except Exception:
                    pass
        ex["registry_slots"] = {k: v for k, v in slots_new.items() if isinstance(v, dict)}
        ex["registry"] = summary
        ex["registry_slot"] = slot
        ex_str = json.dumps(ex, ensure_ascii=False)
        if supabase_store.is_enabled():
            updated = supabase_store.update_listing(lid, {"extra_json": ex_str, "updated_at": _app()._now_iso()})
            return {"ok": True, "registry": summary, "slot": slot, "registry_slots": ex["registry_slots"], "stored_new": stored_new, "listing": updated}
        conn.execute("UPDATE listings SET extra_json=?, updated_at=? WHERE id=?", (ex_str, _app()._now_iso(), lid))
        conn.commit()
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        return {"ok": True, "registry": summary, "slot": slot, "registry_slots": ex["registry_slots"], "stored_new": stored_new, "listing": _app()._row_to_listing(row)}
    finally:
        if own:
            _app()._close_db(conn)


def _registry_run_job(job_id, lid, raw, filename):
    """백그라운드 스레드: 기존 OCR 파이프라인을 그대로 돌리고 진행 상태를 _REGISTRY_JOBS에 기록."""
    with _REGISTRY_JOBS_LOCK:
        job = _REGISTRY_JOBS.get(job_id)
        if not job:
            return
        job["status"] = "running"
        job["message"] = "등기부 분석 중…"
        job["updated_ts"] = time.time()

    def _progress(done, total):
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if not j:
                return
            if total and int(total) > 0:
                j["total_pages"] = int(total)
            j["done_pages"] = int(done)
            j["updated_ts"] = time.time()

    try:
        result = _registry_analyze_and_store(lid, raw, filename, progress_cb=_progress)
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if j:
                j["status"] = "done"
                j["message"] = "등기부 분석 완료"
                j["result"] = result
                if int(j.get("total_pages") or 0) > 0:
                    j["done_pages"] = int(j.get("total_pages") or 0)
                j["updated_ts"] = time.time()
    except Exception as exc:
        try:
            _app().app.logger.warning("registry pdf async job failed: %s", str(exc)[:200])
        except Exception:
            pass
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if j:
                j["status"] = "error"
                j["error"] = ("등기부 분석 중 오류: " + str(exc))[:280]
                j["message"] = ""
                j["updated_ts"] = time.time()


# ── [2026.12.26.6] 매물분석(/map) 등기부 PDF 즉시 분석 — DB·Storage 영구 저장 0바이트 ────────
#    매물 등록 전 권리관계 검토용. 중개사 로그인 세션(_require_active_user)이 있어야 하며,
#    분석 결과는 메모리 임시 작업표(_REGISTRY_JOBS, TTL 10분)로만 돌려주고 아무것도 저장하지 않는다.
def _registry_analyze_ephemeral(raw, filename, progress_cb=None):
    """등기부 PDF 텍스트/OCR 추출 → 파싱만 수행(요약 dict 반환). DB·Storage 쓰기 없음."""
    text, extract_mode = _pdf_extract_text_auto(raw, progress_cb=progress_cb)
    parsed = parse_registry_text(text) if text and len(text.strip()) >= 20 else None
    warnings = list(parsed.get("warnings") or []) if parsed else []
    if parsed:
        summary = dict(parsed)
    else:
        summary = {
            "owner": {}, "owners": [], "cautions": [], "mortgages": [], "max_claim_total": 0,
            "other_rights": [], "viewed_at": "", "property_kind": "확인 안 됨", "address": "",
            "text_chars": len((text or "").strip()),
        }
        warnings.append("PDF에서 글자를 읽지 못했습니다(스캔 이미지 PDF이고 OCR로도 글자를 읽지 못했어요). 원본 PDF 보기만 가능합니다.")
    if extract_mode == "ocr":
        warnings.append("글자가 아닌 이미지(조각) PDF라 한글 OCR로 읽었습니다. 숫자·이름이 일부 틀릴 수 있으니 원본과 대조해 주세요.")
    ocr_err_txt = (_PDF_LAST_OCR_ERR or "")[:160]
    if ocr_err_txt and extract_mode != "ocr":
        warnings.append("OCR 진단: " + ocr_err_txt)
    summary["ocr_error"] = ocr_err_txt
    summary["extract_mode"] = extract_mode
    summary["parsed"] = bool(parsed)
    summary["uploaded_at"] = _app()._now_iso()
    summary["file_name"] = str(filename or "registry.pdf")[:120]
    summary["file_size"] = len(raw)
    summary["warnings"] = warnings
    summary["ephemeral"] = True
    return summary


def _registry_run_ephemeral_job(job_id, raw, filename):
    """백그라운드 스레드: 매물분석 등기부 즉시 분석(저장 없음). 진행 상태만 _REGISTRY_JOBS에 기록."""
    with _REGISTRY_JOBS_LOCK:
        job = _REGISTRY_JOBS.get(job_id)
        if not job:
            return
        job["status"] = "running"
        job["message"] = "등기부 분석 중…"
        job["updated_ts"] = time.time()

    def _progress(done, total):
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if not j:
                return
            if total and int(total) > 0:
                j["total_pages"] = int(total)
            j["done_pages"] = int(done)
            j["updated_ts"] = time.time()

    try:
        summary = _registry_analyze_ephemeral(raw, filename, progress_cb=_progress)
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if j:
                j["status"] = "done"
                j["message"] = "등기부 분석 완료"
                j["result"] = {"ok": True, "registry": summary, "stored_new": False, "ephemeral": True}
                if int(j.get("total_pages") or 0) > 0:
                    j["done_pages"] = int(j.get("total_pages") or 0)
                j["updated_ts"] = time.time()
    except Exception as exc:
        try:
            _app().app.logger.warning("map registry pdf ephemeral job failed: %s", str(exc)[:200])
        except Exception:
            pass
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if j:
                j["status"] = "error"
                j["error"] = ("등기부 분석 중 오류: " + str(exc))[:280]
                j["message"] = ""
                j["updated_ts"] = time.time()


def ocr_diag_payload(init: bool = False, selftest: bool = False):
    """비민감 읽기 전용 OCR 진단 — 파이썬·패키지 import·RapidOCR 초기화·내장 셀프테스트(선택). env·개인정보는 반환하지 않는다."""
    import sys as _sys
    out = {
        "ok": True,
        "python_version": _sys.version.split()[0],
        "packages": {},
        "last_ocr_error": (_PDF_LAST_OCR_ERR or "")[:280],
        "rss_mb": _ocr_rss_mb(),
        "peak_rss_mb": _ocr_peak_rss_mb(),
        "mem_limit_mb": _ocr_mem_limit_mb(),
        "ocr_models": _ocr_models_info(),
    }
    for name in ("fitz", "numpy", "onnxruntime", "rapidocr"):
        try:
            mod = __import__(name)
            out["packages"][name] = {"ok": True, "version": str(getattr(mod, "__version__", "") or "")[:40]}
            continue
        except Exception as e:
            err = e
        if name == "fitz":
            try:
                mod = __import__("pymupdf")
                out["packages"][name] = {"ok": True, "version": str(getattr(mod, "__version__", "") or "")[:40], "via": "pymupdf"}
                continue
            except Exception as e2:
                err = e2
        out["packages"][name] = {"ok": False, "error": str(err)[:120]}
    if init:
        try:
            eng = _ocr_engine()
            out["rapidocr_init"] = {"ok": bool(eng), "error": "" if eng else "빈 엔진"}
        except Exception as e:
            out["rapidocr_init"] = {"ok": False, "error": str(e)[:180]}
    if selftest:
        out["selftest"] = _ocr_selftest()
    out["last_ocr_error"] = (_PDF_LAST_OCR_ERR or "")[:280]
    out["last_ocr_diag"] = _PDF_LAST_OCR_DIAG or _ocr_diag_load()
    out["rss_mb"] = _ocr_rss_mb()
    out["peak_rss_mb"] = _ocr_peak_rss_mb()
    out["dpi"] = OCR_DPI
    out["max_side"] = OCR_MAX_SIDE
    return out
