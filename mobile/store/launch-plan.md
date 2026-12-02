# 청라학습코칭앱 3.0 스토어 출시 준비

2026-12-02 기준. 앱 표시 이름 후보는 ‘청라학습코칭앱 3.0’이다. 시험 APK의 앱 ID는 `kr.cheongla.academy`이며 최초 스토어 등록 전에 확정한다. 개발자 계정 보유 여부는 다시 확인한다. 마지막 확인 기록은 2026-10-13 기준 개인사업자, 양쪽 계정 미등록이다.

## 갤럭시 실기기 확인

기존 `Cheongla-Android-Test.apk`를 갤럭시에서 내려받아 설치한다. 확인한 APK는 버전 1.0, 코드 1, 대상 API 36, 최소 API 24다. 운영 Supabase를 사용하므로 사전 승인된 시험용 학생 계정과 개인정보가 없는 샘플을 사용한다.

| 항목 | 동작 | 합격 기준 |
| --- | --- | --- |
| 로그인 | 승인된 시험용 학생 계정으로 로그인하고 앱을 완전히 종료한 뒤 다시 연다. | 학생 화면에 접근할 수 있고 재실행 후에도 로그인 상태가 유지된다. |
| 일일 학습계획표 | 시험용 계획 하나를 작성해 저장하고 앱을 다시 연 뒤 해당 날짜를 확인한다. | 입력 내용이 같은 날짜에 유지되고 중복 저장되지 않는다. |
| 문제 사진 | 질문 작성 화면에서 사진 선택과 직접 촬영을 각각 시험한다. 제출한 질문을 다시 열어 본다. | 두 방식 모두 미리보기가 나오고 각 질문을 다시 열었을 때 첨부 이미지가 표시된다. |

결과에 갤럭시 모델·Android 버전과 각 항목의 성공 여부를 남긴다. 오류가 나면 멈춘 단계와 오류 문구를 기록한다. 기존 APK 결과는 해당 파일에 대한 기록이다. 새 AAB로 Play 내부 테스트를 할 때도 세 항목을 다시 확인한다.

## Google Play

1. [Play Console](https://play.google.com/console/) 계정 상태를 확인한다. 신규 개인 계정이면 실기기 인증 항목을 처리한다.
2. 최종 앱 ID와 업로드 키를 확정하고, 대상 API 36 이상으로 서명한 AAB를 만들어 내부 테스트에 올린다.
3. 2023-11-13 이후 생성된 개인 개발자 계정은 비공개 테스트에 12명 이상이 14일 연속 참여한 뒤 프로덕션 접근을 신청한다.
4. 앱 액세스 항목에 영어로 재사용 가능한 심사용 계정과 핵심 동선을 안내한다. 운영 학생 자료 대신 샘플 자료를 사용한다.

[기기 인증](https://support.google.com/googleplay/android-developer/answer/14316361) · [대상 API](https://support.google.com/googleplay/android-developer/answer/11926878?hl=ko) · [내부 테스트](https://support.google.com/googleplay/android-developer/answer/9845334) · [비공개 테스트](https://support.google.com/googleplay/android-developer/answer/14151465) · [심사 접근](https://support.google.com/googleplay/android-developer/answer/15748846)

## Apple App Store

1. [Apple Developer](https://developer.apple.com/kr/help/account/membership/program-enrollment/) 등록 상태를 확인한다. 개인사업자로 개인 등록 시 판매자 표시는 개인의 법적 이름이다.
2. 확정된 Bundle ID 및 Apple 개발팀으로 iOS에 서명한다. macOS의 Xcode 26 이상과 iOS 26 SDK 기준으로 아카이브해 [App Store Connect](https://appstoreconnect.apple.com/)에 올린다.
3. TestFlight에서 iPhone과 iPad로 로그인·학습계획표 저장·사진 선택 및 촬영을 확인한다. 심사 계정으로 승인 대기 없이 주요 기능에 접근할 수 있게 준비한다. 링크 배포를 택할 경우 승인·로그인 절차는 계속 적용한다. App Store 검색 비노출 배포는 별도 요청과 Apple 승인이 필요하다.

[빌드 업로드](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/) · [SDK 요구사항](https://developer.apple.com/support/upcoming-requirements/) · [심사 가이드](https://developer.apple.com/app-store/review/guidelines/) · [검색 비노출 배포](https://developer.apple.com/support/unlisted-app-distribution/)

## 두 스토어 공통 제출 준비

- 공개 개인정보처리방침과 고객지원 URL, 앱 개인정보 표시 및 Google 데이터 보안 응답을 실제 처리 내역과 대조한다.
- 현재 소스의 회원탈퇴는 이용 중지 방식이다. 보존 기준을 확정한 뒤 앱 내 계정 삭제 요청, 연결 데이터 삭제 처리, Google Play용 외부 요청 경로를 준비한다.
- 스크린샷은 시험 계정으로 촬영한다. 설치형 앱에서 확인한 기능으로 소개문을 구성한다. 현재 설치형 앱의 알림은 앱 내 알림함을 기준으로 안내한다.

[Google 사용자 데이터 정책](https://support.google.com/googleplay/android-developer/answer/10144311) · [Apple 계정 삭제 기준](https://developer.apple.com/go/?id=ar-ad-support)

### 스토어 소개문 초안

**짧은 설명**
청라 재원생과 학부모를 위한 일일 학습계획표, 질문·답변, 학원 공지 앱

**상세 설명**
청라학원 학생은 일일 학습계획표에 그날의 공부 계획을 기록하고, 질문에 문제 사진을 첨부해 선생님의 답변을 확인할 수 있습니다. 학부모는 학원 공지와 학사 일정을 확인할 수 있습니다. 회원가입 후 학원의 승인을 받으면 계정 권한에 맞는 메뉴를 이용할 수 있습니다.
