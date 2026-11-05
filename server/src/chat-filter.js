// 물섬 채팅 필터: 욕설·비속어를 ♡ 로 가립니다.
// 글자 사이에 공백·숫자·기호를 끼워 넣는 우회("시 발", "씨1발")도 잡습니다.
// 오탐을 줄이기 위해 일상어와 겹치는 단어(예: '미친', '새끼' 단독)는 넣지 않았습니다.

const BAD_WORDS = [
  // 한국어
  '시발', '씨발', '씨바', '시바', '씨빨', '시빨', '씨팔', '시팔', '쓰발', '슈발', '십발', 'ㅅㅂ', 'ㅆㅂ', 'ㅅㅃ',
  '병신', '븅신', '빙신', '병쉰', 'ㅂㅅ',
  '좆', '존나', '졸라', '좃나', 'ㅈㄴ', 'ㅈ같',
  '개새끼', '개새', '개색', '개쌔', '씨새끼', '썅', '쌍놈', '쌍년',
  '미친놈', '미친년', '미친새', '또라이', '돌아이',
  '지랄', 'ㅈㄹ', '염병', '엠창', '느금', '니애미', '니미럴', '니엄마', '애미뒤', '애비뒤',
  '보지', '자지', '섹스', '야동', '창녀', '걸레년', '꼴리',
  '닥쳐', '꺼져라', '죽어라', '자살해',
  // 영어
  'fuck', 'fuk', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'pussy', 'cunt', 'nigger', 'nigga', 'faggot', 'motherfucker', 'slut', 'whore'
];

// 글자 사이 허용 구분자: 한글·영문이 아닌 모든 문자(공백, 숫자, 기호 등) 0~3개
const SEP = '[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z]{0,3}';

function escapeChar(ch) {
  return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PATTERNS = BAD_WORDS.map(w => new RegExp(Array.from(w).map(escapeChar).join(SEP), 'gi'));

export function filterChat(text) {
  let out = String(text || '');
  let flagged = false;
  for (const re of PATTERNS) {
    re.lastIndex = 0;
    if (re.test(out)) {
      flagged = true;
      re.lastIndex = 0;
      out = out.replace(re, m => '♡'.repeat(Math.max(1, Math.min(4, Array.from(m.replace(/\s/g, '')).length))));
    }
  }
  return { text: out, flagged };
}

export function filterName(name) {
  return filterChat(name).text;
}
