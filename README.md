# 비비 지도탐색(매물정보) — Render 무료 웹 배포 패키지

강상중님의 `매물정보` 미니앱을 **Render 무료 웹 서비스**로 그대로 올리는 독립 패키지입니다.
피클 앱 안의 `매물정보`(mini-apps/bibi-map-explorer)는 건드리지 않았습니다.

## 1. Render 설정값 3줄

| 항목 | 값 |
| --- | --- |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 60` |
| Health Check Path | `/healthz` |

- Instance Type: **Free**, Region: **Singapore** (한국과 가까움)
- Python: `3.12.8` (`render.yaml`의 `PYTHON_VERSION`)

### 올리는 방법

1. **이 폴더의 내용물을** 새 GitHub 저장소의 루트에 그대로 올립니다.
2. Render 대시보드에서 **New → Blueprint** → 저장소 선택 → `render.yaml` 자동 인식 → **Apply**.
   (또는 **New → Web Service** → 저장소 선택 → 위 3줄 직접 입력 → Create)
3. 배포가 끝나면 `https://<서비스 이름>.onrender.com` 주소가 나옵니다.
   (서비스 이름을 `bibi-map-web`으로 하면 `https://bibi-map-web.onrender.com`, 이미 쓰는 이름이면 뒤에 문자가 붙습니다.)

## 2. 환경변수

- **`DATA_GO_KR_KEY` (선택 입력)** — 공공데이터포털 일반 인증키.
  지금 코드는 이 키 없이 동작하는 무인증 자료원(토지이음·핀테이트·콘마켓·직방·법제처 OPEN LAW MCP)만으로 조회합니다. `render.yaml`에 `sync: false`로 선언돼 있어 Render 화면에서 값만 넣으면 되고, **비워 둬도 정상 동작합니다.** (키 값은 어떤 파일에도 적지 않았습니다.)
- **`KAKAO_REST_API_KEY` / `VWORLD_API_KEY` (선택)** — 아래 "주소 검색 범위" 참고. Render 대시보드의 Environment에 직접 추가하면 됩니다.

## 3. 주소 검색 범위 (중요)

- 피클 앱 안에서는 앱이 제공하는 `maps` 지오코더로 전국 주소의 좌표를 찾습니다. Render 서버에는 이 기능이 없어서, 배포본은 아래 순서로 좌표를 찾습니다.
  1. `maps` CLI (있으면 — 피클 환경)
  2. Kakao Local 주소검색 (`KAKAO_REST_API_KEY`가 있을 때)
  3. VWorld 주소좌표 (`VWORLD_API_KEY`가 있을 때)
  4. **사직동 내장 지번좌표** (키 없이 동작 — 사직동 861필지, 2026-12-24 기준. 사직동 도로명주소는 건축물대장으로 지번을 찾아 연결)
- 그래서 **키 없이도** 기본 화면인 `부산광역시 동래구 사직동 98-8`과 사직동 일대 지번·도로명주소 조회는 정확히 동작합니다.
- 사직동 밖 다른 지역 지번을 검색하려면 `KAKAO_REST_API_KEY`(Kakao Developers, 무료) 또는 `VWORLD_API_KEY`(VWorld, 무료)를 Render 환경변수에 넣으세요. 둘 다 무료 발급이며, 하나만 있으면 됩니다. 상호·건물명 검색도 `KAKAO_REST_API_KEY`가 있으면 됩니다.

## 4. Render 무료 플랜 주의사항

- **절전**: 15분 동안 접속이 없으면 잠들고, 다음 첫 접속 때 깨는 데 30초~1분쯤 걸립니다(그동안 Render 로딩 화면이 뜸). 한 번 깨어나면 이후 조회는 바로 됩니다.
- **캐시 초기화**: 무료 플랜은 임시 디스크라 재시작·재배포·절전 때 로컬 캐시가 사라집니다. 그래서 SQLite 캐시(`cache.db`)와 OSM 타일 캐시를 `/tmp`에 두었고, 사라져도 자동으로 다시 받습니다(그 직후 첫 조회만 조금 느림).
- **사용량**: 한 달 750 인스턴스 시간 제한이 있습니다. 외부 API를 아주 많이 부르면 Render가 무료 서비스를 잠시 중지할 수 있습니다.

## 5. 로컬에서 미리 보기

```bash
cd deploy/bibi-map-web
pip install -r requirements.txt
python3 app.py                    # http://localhost:5000
# 또는 Render와 같은 방식
gunicorn app:app --bind 0.0.0.0:5000 --workers 1 --threads 4 --timeout 60
```

## 6. 파일 구성

- `app.py` — 독립 실행용 보완: `/`·`/index.html`(HTML), `/tiles/<파일>`(내장 지도), `/healthz` 추가, 캐시 경로 `/tmp`, `PORT` 환경변수, GeoCLI 없는 서버용 지오코딩 폴백. (원본 `mini-apps/bibi-map-explorer/app.py`는 그대로 둠)
- `index.html` — 브라우저 탭 제목에 앱 이름 "매물정보"만 보탬, 나머지는 원본과 동일. (`floor_data.py`, `sajik_data.py`, `store_data.py`, `trade_data.py`, `tiles/z15.jpg`~`z17.jpg`도 원본과 동일)
- `requirements.txt`, `render.yaml`, `Procfile`, `.gitignore`
