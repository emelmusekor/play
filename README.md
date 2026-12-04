# 수업 게임 허브 (학생용)

주소: https://emelmusekor.github.io/play/

## 선생님 안내
- 학년 미리 고르기: `?g=4` 또는 `?g=6`
- 시작 날짜 바꾸기: `games.json` 맨 위 `"startDate"` 를 시작 주 월요일로 고쳐요. 오늘 날짜로 주차를 계산해요(1~4, 범위 밖은 가까운 주).
- 주차 바꾸기: 주소 끝에 `?w=2` 를 붙이거나, 게임마다 `"week"` 숫자를 바꿔요.

## 게임 추가 (3줄)
1. 그림을 960×540 webp로 `site/shots/` 에 넣어요.
2. `site/games.json` 에 한 줄을 더해요: `{"id":"","title":"","line":"","grades":[4,5],"url":"","img":"shots/....webp"}`
3. 커밋하고 push 하면 끝이에요.
