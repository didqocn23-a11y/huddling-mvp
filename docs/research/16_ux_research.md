# 16. 조사 — 금융 약자 어르신의 답은 믿을 수 있나, 잘못 누름은 어떻게 막나

> **한 줄 요약:** 인지가 흐려지기 시작한 분일수록 '나갔어요'라는 본인 답이 틀릴 수 있다. 앱은 답을 확인하는 도구가 아니라 안부를 물을 계기다. 잘못 누름은 '되돌리기'와 '처음부터 덜 틀리게'로 그 자리에서 잡는다.

* 날짜: 2026-12-14
* 계기: 어르신이 '모르겠어요'를 누르자마자 바로 기록돼 취소할 수 없었다(12/14 사용자 실사용). 그리고 "매달 마지막 날 질문을 어르신이 기억할 수 있을까?"라는 사용자 물음.
* 이 조사로 만든 것: [guidelines.md](../guidelines.md)

---

## 1. 어르신 본인의 답은 이 대상에게 믿기 어렵다

* 나이 든 분은 대체로 자기 돈 관리 능력을 잘 안다. 하지만 **인지 저하가 시작되면 그 감각부터 흐려진다.** — Binghamton 대학 연구([Newswise](https://www.newswise.com/articles/study-finds-seniors-are-money-savvy-until-dementia-sets-in))
* 노인학 연구에서는 본인이 말한 답보다 실제 기록을 더 믿는다. — [PMC: 노인 재정 관리 위험 자기 보고 척도](https://pmc.ncbi.nlm.nih.gov/articles/PMC9250658)
* **치매 진단 최대 6년 전부터 납부를 놓치기 시작한다.** — [Johns Hopkins](https://hub.jhu.edu/2020/12/02/dementia-finances-missed-payments/)
* → 우리가 지키려는 분일수록, 잘못 누르지 않아도 '나갔어요'가 틀릴 수 있다.

## 2. 다른 서비스는 기억 대신 실제 기록을 본다

* 미국 Carefull: 은행·카드 계좌를 **읽기만 하는 권한**으로 연결해 납부 누락을 찾는다. — [AARP](https://www.aarp.org/personal-technology/tools-to-avoid-elder-financial-abuse/)
* 국내: 은행 앱의 '자동이체 처리결과'에서 성공·실패를 최근 6개월까지 볼 수 있다. — [하나은행 안내(PDF)](https://biz.hanabank.com/cont/download/menual/trn/trn_pdf_4_4_3.pdf)
* 어카운트인포: 자동이체가 **등록돼 있는지**만 보여 주고, 그 달 출금 결과는 잘 안 보여 준다. — [korea.legal](https://korea.legal/wiki/%ea%b3%84%ec%a2%8c%c2%b7%ec%b9%b4%eb%93%9c-%ec%9e%90%eb%8f%99%eb%82%a9%eb%b6%80%eb%a5%bc-%ec%a1%b0%ed%9a%8c%ed%95%98%ea%b3%a0-%ed%95%b4%ec%a7%80%c2%b7%eb%b3%80%ea%b2%bd%ed%95%98/), [신한금융 인사이트](https://shinhangroup.com/kr/archive/insight/extend/detail/33041)
* 계좌 연결은 지금 하지 않는다(D29, PRD '안 만들 것 2'). 첫 실험 숫자를 본 뒤 다시 논의한다.

## 3. 잘못 누름 막기

* 웹 접근성 기준 **WCAG 3.3.4**: 돈이나 기록에 관한 입력이면 셋 중 하나를 갖춘다 — **되돌리기**, 오류 검사, **보내기 전 확인**. — [W3C](https://www.w3.org/WAI/WCAG21/Understanding/error-prevention-legal-financial-data)
* 인지 접근성 논의에서는 확인 창보다 되돌리기를 권하는 의견이 있다. — [W3C 인지 접근성 메일링 리스트](https://lists.w3.org/Archives/Public/public-cognitive-a11y-tf/2020Apr/0059.html)
* 노인은 터치 실수가 더 많다. 되돌리기만으로는 실수 비용이 다 사라지지 않으니 **처음부터 덜 틀리게**(버튼 간격, 크기) 해야 한다. — [UBC](https://www.cs.ubc.ca/labs/edapt/papers/moffatt2010.pdf), [TU Delft](https://repository.tudelft.nl/record/uuid:8f90440f-f64e-4fd6-ba92-70ea90a57b58)
* 노인을 대상으로 '되돌리기'와 '확인 창'을 직접 비교한 연구는 **찾지 못했다.**
* 금융위원회 '고령자 친화 모바일 금융앱 가이드라인'(2022)에서도 이 부분의 구체적 기준은 **찾지 못했다.** — [금융위원회](https://www.fsc.go.kr/no010101/77426), [MTN](https://news.mtn.co.kr/news-detail/2022022410372929266)

## 4. 우리에게 주는 뜻

1. 앱은 **확인 도구가 아니라 안부의 계기**다. PRD에 이 한계를 적는다.
2. 잘못 누름은 그 자리에서: **되돌리기**와 **누른 것 크게 다시 보여 주기**, 버튼 사이 띄우기.
3. 어르신께 **기억을 묻지 않는다.** 마지막 날 질문(S20)도 "기억나세요?"가 아니라 지금 눈앞에 있는 것을 보는 질문으로 바꾼다. 예: "우편함이나 문자에 '미납'이라는 말이 있나요?" [가정: 문안은 실험 전에 다시 정함]
4. 답이 맞는지 재는 일은 **발신인에게 얹지 않는다.** 처음 제안한 '매달 통장 맞춰 보기'는 바쁜 발신인에게 일이 더 생겨서 뺐다(12/14 사용자 기준). 지금 쌓이는 기록으로만 잰다.
