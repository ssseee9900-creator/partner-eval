# 파트너사 이행수준평가 홈페이지 설치 안내

화면은 **GitHub Pages**, 로그인·자료 저장은 **Supabase**, 자동평가는 **Claude AI**를 써요.
메뉴 이름은 서비스가 바꿀 수 있어서 조금 다를 수 있어요.

> **꼭 지켜 주세요**
> - `private` 폴더(초기데이터.json, 체험판.html)에는 실제 업체 자료가 있어요. GitHub에 올리지 마세요.
> - Supabase의 Secret 키와 Claude API 키는 `config.js`나 GitHub에 넣지 마세요.

## 1. Supabase 만들기
1. supabase.com에서 가입하고 새 프로젝트를 만들어요. 지역은 Seoul, 데이터베이스 비밀번호는 따로 보관하세요.
2. **SQL Editor**에 `supabase/schema.sql` 내용을 모두 붙여넣고 Run을 눌러요.
3. **Authentication → Sign In / Providers → Email**에서 **Confirm email**을 꺼요. (메일 확인 대신 관리자가 직접 승인해요)

## 2. 자동평가 연결 (화면만 먼저 시험하려면 건너뛰어도 돼요)
1. platform.claude.com에서 결제 수단을 등록하고 API 키를 만들어요. **여기부터 비용이 나올 수 있어요.** 그곳의 월 사용 한도도 함께 정해 두세요.
2. Supabase **Edge Functions → Secrets**에 이름 `ANTHROPIC_API_KEY`, 값은 만든 키로 저장해요.
3. **Edge Functions → Deploy a new function → Via Editor**에서 이름을 `partner-eval`로 하고 `supabase/functions/partner-eval/index.ts` 내용을 붙여넣어 배포해요.
   비밀번호 초기화도 이 함수를 쓰니, AI를 나중에 쓰더라도 배포는 해 두는 게 좋아요.

## 3. 홈페이지 올리기
1. Supabase 프로젝트의 **API 주소(URL)**와 **Publishable 키**를 `docs/config.js`에 넣어요. 이 두 값은 공개돼도 괜찮은 값이에요.
2. 바꾼 `config.js`를 이 저장소에 올려요. 저장소가 공개라 업체 자료와 평가 기준은 절대 함께 올리지 마세요.
3. 저장소 **Settings → Pages**에서 Branch를 `main`, 폴더를 `/docs`로 정하고 저장해요. 잠시 뒤 홈페이지 주소가 나와요.

## 4. 관리자 되기
1. 홈페이지에서 회원가입을 신청해요.
2. Supabase SQL Editor에서 `select make_admin('내 이메일');`을 실행해요.
3. 홈페이지로 돌아와 [승인됐는지 확인]을 누르고 `초기데이터.json`을 올려요. 처음 한 번만 하면 돼요.
4. 다른 평가자가 가입하면 **설정 → 관리자**에서 승인해요.

## 비용
| 항목 | 비용 |
|---|---|
| GitHub Pages | 무료 (공개 저장소) |
| Supabase | 무료로 시작. 일주일 동안 안 쓰면 멈추고, 저장 공간이 부족해지면 월 25달러 요금제가 필요해요 |
| 자동평가 | 100쪽 약 1,700원, 300쪽 약 4,100원 (Opus 5.6 일괄처리, 1달러 1,500원, 부가세 별도 추정) |

자동평가 월 한도는 처음에 20달러예요. 관리자 화면에서 바꿀 수 있어요.

## 알아둘 점
- 자동평가에 넣은 자료는 Anthropic 서버로 전송돼요. 기본 모델(Opus 5.6)은 자료를 30일 보관하는 조건으로 제공돼요.
- 제출자료 원본은 Supabase에 남아요. 분석이 끝나면 결과 화면에서 원본만 지울 수 있어요.
- 자동평가는 보통 1시간 안에 끝나지만 최대 24시간이 걸릴 수 있어요.

## 개발용
`python3 tools/build.py --demo`는 `docs/index.html`과 `private/체험판.html`을 다시 만들어요. `tests`는 로컬 Postgres로 돌리는 통합 시험이에요.
