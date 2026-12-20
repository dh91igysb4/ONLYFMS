# 펨타듀 밸리 26/27 홈 유니폼

기존 상의의 구매 기록·가격·썸네일 순서를 유지한다. 붉은 상의 두 벌은 맨체스터 유나이티드와 리버풀 순이다. 레스터 시티는 공식 판매 옵션 중 가슴 광고가 없는 쪽을 썼다. 소매 광고와 선수별 이름·등번호는 생략했다. 16픽셀 대체 화면은 몸판과 깃, 소매 색을 사용한다.

| 구단 공식 발표 | 상의 ID | 문양 원본 |
| --- | --- | --- |
| [아스톤 빌라](https://www.avfc.co.uk/homekit-2627/) | `kit-claret` | [ESPN](https://a.espncdn.com/i/teamlogos/soccer/500/362.png) |
| [맨체스터 유나이티드](https://www.manutd.com/en/news/united-and-adidas-launch-new-home-kit-for-202627-season) | `kit-red` | [ESPN](https://a.espncdn.com/i/teamlogos/soccer/500/360.png) |
| [리버풀](https://www.liverpoolfc.com/news/lfc-and-adidas-unveil-2026-27-home-kit-inspired-iconic-title-winning-season) | `kit-redwhite` | [ESPN](https://a.espncdn.com/i/teamlogos/soccer/500/364.png) |
| [뉴캐슬 유나이티드](https://www.newcastleunited.com/en/news/newcastle-united-and-adidas-unveil-2026-27-home-kit) | `kit-stripes` | [ESPN](https://a.espncdn.com/i/teamlogos/soccer/500/361.png) |
| [레스터 시티](https://www.lcfc.com/media-article/leicester-city-lcfc-adidas-home-kit-shirt-2026-2027-sale-buy-shop) | `kit-royal` | [ESPN](https://a.espncdn.com/i/teamlogos/soccer/500/375.png) |
| [토트넘 홋스퍼](https://www.tottenhamhotspur.com/news/1074148/gallery-new-nike-202627-home-kit-up-close) | `kit-white` | [ESPN](https://a.espncdn.com/i/teamlogos/soccer/500/367.png) |

게임 내 인쇄는 작은 크기에 맞춰 간략화했다. 문양은 96×96 RGBA로 축소하고 zlib으로 압축해 `home-crests.mjs`에 담았다. 순서는 `homeIds`와 같다. 셔츠는 구단당 한 번만 텍스처를 만들며 외부 이미지를 요청하지 않는다. 구단과 제조사, 후원사 문양·상표의 사용 허가는 별도로 확인하지 않았다.

## 다시 보기

저장소 루트에서 `node valley-blockout/audit/build-home.mjs`와 `node valley-blockout/audit/build-wardrobe.mjs`를 실행한다. `valley-blockout/proof/remaster/home-kits.html`에서 정면, 뒷면, 착용과 낚싯대를 비교할 수 있다. 카드에서 같은 상의를 입은 옷장으로 이동한다.
