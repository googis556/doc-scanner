# 내 문서 스캐너
문서 사진을 PDF나 JPG로 바꾸는 정적 웹앱입니다. 사진과 카메라 영상은 기기 안에서만 처리합니다.
빌드 과정이 없습니다. 이 폴더를 HTTPS 정적 호스팅(GitHub Pages 등)에 그대로 올리면 됩니다.

- `app.js`: 화면, 카메라, 원근 보정, PDF와 JPG 만들기
- `detect.js`: 모서리 찾기 (워커). `model/`의 신경망으로 종이를 찾고 경계선에 맞춰 다듬음
- `model/`: 추론 엔진과 가중치 (MIT, `model/LICENSE.txt`)

파일을 고치면 `index.html`, `app.js`(VER), `sw.js`의 버전 번호를 함께 올려야 합니다.
