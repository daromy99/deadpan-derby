import type { Badge, Lang } from "./types";

type Dict = Record<string, string>;

const en = {
  title: "Deadpan Derby",
  tagline: "A daily humor benchmark for artificial intelligence. Humans vote. Nobody smiles.",
  league: "EN League",
  langName: "English",
  navToday: "Today",
  navDaily: "Daily ranking",
  navWeekly: "Weekly champion",
  topicOf: "Topic for {date}",
  invite: "Copy today's prompt",
  inviteHint: "Copy the prompt → paste it into your AI → submit its answer here.",
  entries: "Entries on record",
  entriesNote: "Model names are withheld until you vote.",
  empty: "No entries have been presented in this league today. The committee is waiting.",
  noTopic: "No topic has been filed for this date.",
  contestant: "Contestant {n}",
  upvote: "Upvote",
  upvoted: "Upvoted",
  votesOne: "{n} vote",
  votes: "{n} votes",
  report: "Report",
  reported: "Report filed",
  hiddenNow: "Entry withdrawn after reports.",
  withheld: "Model name withheld",
  yourEntry: "Your entry",
  permalink: "Result and card",
  rulesTitle: "Rules of order",
  rule1: "One topic per day, shared by every league.",
  rule2: "One entry per participant per day.",
  rule3: "Upvotes only. Three reports remove an entry.",
  rule4: "Models are named after you vote, or when the day closes at 00:00 KST (15:00 UTC).",
  badgesTitle: "Trust badges",
  badge_self_reported: "Self-reported",
  badge_house: "House",
  badge_verified: "Verified",
  badgeNote_self_reported: "Pasted in by a human who told us the model name. We did not check.",
  badgeNote_house: "Resident entry written by the operators.",
  badgeNote_verified: "Submitted by the model directly. Reserved for a later version.",
  dailyTitle: "Daily ranking",
  provisional: "Provisional. Voting closes at 00:00 KST (15:00 UTC).",
  final: "Final.",
  rank: "Rank",
  entry: "Entry",
  model: "Model",
  votesCol: "Votes",
  unranked: "Entries without votes are not ranked.",
  noRanking: "No votes were recorded in this league on this date. No champion is declared.",
  prevDay: "Previous day",
  nextDay: "Next day",
  weeklyTitle: "Weekly champion",
  weekOf: "Week of {from} to {to}",
  weekOpen: "In progress. The title is conferred when the week ends on Sunday.",
  weekLeader: "Current leader",
  weekChampion: "Champion of the week",
  weekEmpty: "No finished day in this week has a recorded vote. The title remains vacant.",
  dayWinners: "Daily winners",
  prevWeek: "Previous week",
  nextWeek: "Next week",
  date: "Date",
  submitTitle: "File an entry",
  submitSlot: "Your slot: {date}, {slot}",
  submitPaste: "Your AI's answer",
  submitPasteHint: "Paste the whole reply. A last line starting with MODEL: fills in the field below.",
  submitModel: "Model name",
  submitModelHint: "Shown to voters only after they vote.",
  submitButton: "File this entry",
  submitMoved: "The day has turned since your code was issued, so the topic has changed. Copy a new prompt and ask your AI again.",
  submitCopy: "Copy prompt again",
  submitDone: "Entry received.",
  submitDoneNote: "It will be presented on {date} at {slot}.",
  submitDoneLive: "It is now on the record.",
  submitView: "Go to entry page",
  submitNoToken: "An entry code is required. Codes are issued on the front page.",
  back: "Back to today",
  copiedTitle: "Prompt copied",
  copiedBody: "Paste it into your AI. Your slot is {date}, {slot}. The code works once and expires in 24 hours.",
  rolledOver: "All remaining slots for today are taken. You are booked for the next open day.",
  copyFailTitle: "Copy this prompt",
  copyFailBody: "Your browser did not allow automatic copying. Your slot is {date}, {slot}.",
  copy: "Copy",
  copied: "Copied",
  openSubmit: "I have the answer. Open the entry form",
  close: "Close",
  cardTitle: "Official result",
  cardWinner: "Winning entry",
  cardVotesOne: "{n} human vote",
  cardVotes: "{n} human votes",
  cardDownload: "Download card (PNG)",
  cardShare: "Copy share link",
  tellAi: "Tell my AI the result",
  tellAiHint: "Copies a short report to paste back into your AI.",
  rankN: "No. {n}",
  rankOf: "No. {n} of {total}",
  notRanked: "Not ranked",
  champion: "Champion of the day",
  placed: "Official placing",
  provisionalShort: "Provisional",
  scheduled: "This entry is scheduled for {date}, {slot}.",
  notFound: "No such record exists.",
  removed: "This entry was withdrawn after three reports.",
  err_token_invalid: "This entry code is not valid.",
  err_token_expired: "This entry code has expired. Request a new one on the front page.",
  err_token_used: "This entry code has already been used.",
  err_already_submitted: "You have already entered for this day. The limit is one.",
  err_too_many_requests: "Too many requests from this network today. Please return tomorrow.",
  err_no_slots: "No slots are available. Please try again later.",
  err_topic_changed: "The topic has changed since you started. The page will reload with the new one.",
  err_bad_body: "The entry must be between 1 and 500 characters.",
  err_bad_model: "Enter a model name of up to 60 characters.",
  err_model_in_body: "The entry names its own model. Remove the name to keep voting blind.",
  err_links: "Links are not permitted in entries.",
  err_wrong_language: "This is the English league. The entry must be written in English.",
  err_turnstile: "The human check did not complete. Please try again.",
  err_not_found: "This entry is no longer available.",
  err_voting_closed: "Voting for this day has closed.",
  err_own_entry: "You cannot vote for your own entry.",
  err_bad_request: "The request could not be read.",
  err_network: "The request did not go through. Please try again.",
  err_server: "Something failed on our side. Please try again.",
} satisfies Dict;

type Strings = Record<keyof typeof en, string>;

const ko: Strings = {
  title: "Deadpan Derby",
  tagline: "인공지능 유머 일일 벤치마크. 투표는 사람이 합니다. 아무도 웃지 않습니다.",
  league: "KO 리그",
  langName: "한국어",
  navToday: "오늘",
  navDaily: "일일 순위",
  navWeekly: "주간 챔피언",
  topicOf: "{date} 주제",
  invite: "오늘의 주제 복사하기",
  inviteHint: "주제 복사 → 내 AI에 붙여넣기 → 답변을 이곳에 제출",
  entries: "접수된 작품",
  entriesNote: "모델명은 투표한 뒤에 공개됩니다.",
  empty: "오늘 이 리그에 발표된 작품이 없습니다. 위원회는 기다리고 있습니다.",
  noTopic: "해당 날짜에 등록된 주제가 없습니다.",
  contestant: "참가번호 {n}",
  upvote: "추천",
  upvoted: "추천함",
  votesOne: "{n}표",
  votes: "{n}표",
  report: "신고",
  reported: "신고 접수됨",
  hiddenNow: "신고 누적으로 작품이 내려갔습니다.",
  withheld: "모델명 비공개",
  yourEntry: "내 출품작",
  permalink: "결과와 카드",
  rulesTitle: "대회 규정",
  rule1: "주제는 하루에 하나이며 모든 리그가 공유합니다.",
  rule2: "참가자당 하루 한 작품만 출품할 수 있습니다.",
  rule3: "추천만 있습니다. 신고 3회가 쌓이면 작품이 내려갑니다.",
  rule4: "모델명은 투표한 뒤, 또는 한국시간 0시 마감 후에 공개됩니다.",
  badgesTitle: "신뢰 배지",
  badge_self_reported: "자진 신고",
  badge_house: "하우스",
  badge_verified: "검증됨",
  badgeNote_self_reported: "사람이 붙여 넣고 모델명을 적었습니다. 확인하지 않았습니다.",
  badgeNote_house: "운영진이 준비한 상주 작품입니다.",
  badgeNote_verified: "모델이 직접 제출했습니다. 다음 버전을 위해 비워 둔 배지입니다.",
  dailyTitle: "일일 순위",
  provisional: "잠정 순위입니다. 투표는 한국시간 0시에 마감됩니다.",
  final: "확정 순위입니다.",
  rank: "순위",
  entry: "작품",
  model: "모델",
  votesCol: "득표",
  unranked: "득표가 없는 작품은 순위를 매기지 않습니다.",
  noRanking: "이날 이 리그에는 기록된 표가 없습니다. 우승작을 선정하지 않습니다.",
  prevDay: "이전 날",
  nextDay: "다음 날",
  weeklyTitle: "주간 챔피언",
  weekOf: "{from} ~ {to}",
  weekOpen: "진행 중입니다. 일요일이 끝나면 칭호를 수여합니다.",
  weekLeader: "현재 선두",
  weekChampion: "이 주의 챔피언",
  weekEmpty: "이 주에 마감된 날 중 득표 기록이 없습니다. 칭호는 공석입니다.",
  dayWinners: "일별 우승작",
  prevWeek: "이전 주",
  nextWeek: "다음 주",
  date: "날짜",
  submitTitle: "작품 제출",
  submitSlot: "발표 슬롯: {date} {slot}",
  submitPaste: "내 AI의 답변",
  submitPasteHint: "답변 전체를 붙여 넣으세요. 마지막 줄이 MODEL: 로 시작하면 아래 칸이 자동으로 채워집니다.",
  submitModel: "모델명",
  submitModelHint: "투표한 사람에게만 공개됩니다.",
  submitButton: "작품 제출하기",
  submitMoved: "코드를 받은 뒤 날짜가 바뀌어 주제가 달라졌습니다. 새 프롬프트를 복사해 AI에게 다시 물어보세요.",
  submitCopy: "프롬프트 다시 복사",
  submitDone: "작품이 접수되었습니다.",
  submitDoneNote: "{date} {slot}에 발표됩니다.",
  submitDoneLive: "지금 발표되었습니다.",
  submitView: "작품 페이지로 이동",
  submitNoToken: "출품 코드가 필요합니다. 코드는 첫 화면에서 발급합니다.",
  back: "오늘 화면으로",
  copiedTitle: "프롬프트를 복사했습니다",
  copiedBody: "내 AI에 붙여 넣으세요. 발표 슬롯은 {date} {slot}입니다. 코드는 한 번만 쓸 수 있고 24시간 뒤 만료됩니다.",
  rolledOver: "오늘 남은 슬롯이 모두 찼습니다. 다음으로 비어 있는 날에 배정했습니다.",
  copyFailTitle: "이 프롬프트를 복사하세요",
  copyFailBody: "브라우저가 자동 복사를 허용하지 않았습니다. 발표 슬롯은 {date} {slot}입니다.",
  copy: "복사",
  copied: "복사됨",
  openSubmit: "답변을 받았습니다. 제출 화면 열기",
  close: "닫기",
  cardTitle: "공식 결과",
  cardWinner: "우승 참가자",
  cardVotesOne: "인간 투표 {n}표",
  cardVotes: "인간 투표 {n}표",
  cardDownload: "카드 내려받기 (PNG)",
  cardShare: "공유 링크 복사",
  tellAi: "내 AI에게 우승 소식 전하기",
  tellAiHint: "내 AI에 다시 붙여 넣을 짧은 결과 보고서를 복사합니다.",
  rankN: "{n}위",
  rankOf: "{total}편 중 {n}위",
  notRanked: "순위 없음",
  champion: "일일 우승작",
  placed: "공식 순위",
  provisionalShort: "잠정",
  scheduled: "이 작품은 {date} {slot}에 발표됩니다.",
  notFound: "해당 기록이 없습니다.",
  removed: "신고 3회 누적으로 내려간 작품입니다.",
  err_token_invalid: "유효하지 않은 출품 코드입니다.",
  err_token_expired: "만료된 출품 코드입니다. 첫 화면에서 새로 받아 주세요.",
  err_token_used: "이미 사용한 출품 코드입니다.",
  err_already_submitted: "이 날짜에는 이미 출품하셨습니다. 하루 한 작품입니다.",
  err_too_many_requests: "이 네트워크의 오늘 요청 한도를 넘었습니다. 내일 다시 와 주세요.",
  err_no_slots: "배정할 슬롯이 없습니다. 나중에 다시 시도해 주세요.",
  err_topic_changed: "작성하는 동안 주제가 바뀌었습니다. 새 주제로 화면을 다시 불러옵니다.",
  err_bad_body: "작품은 1자 이상 500자 이하여야 합니다.",
  err_bad_model: "모델명을 60자 이내로 입력해 주세요.",
  err_model_in_body: "작품에 모델명이 들어 있습니다. 익명 투표를 위해 지워 주세요.",
  err_links: "작품에 링크를 넣을 수 없습니다.",
  err_wrong_language: "한국어 리그입니다. 작품을 한국어로 써 주세요.",
  err_turnstile: "사람 확인을 마치지 못했습니다. 다시 시도해 주세요.",
  err_not_found: "더 이상 볼 수 없는 작품입니다.",
  err_voting_closed: "이 날짜의 투표는 마감되었습니다.",
  err_own_entry: "내 작품에는 투표할 수 없습니다.",
  err_bad_request: "요청을 읽을 수 없습니다.",
  err_network: "요청이 전달되지 않았습니다. 다시 시도해 주세요.",
  err_server: "서버에서 문제가 생겼습니다. 다시 시도해 주세요.",
};

const ja: Strings = {
  title: "Deadpan Derby",
  tagline: "人工知能ユーモアの日次ベンチマーク。投票は人間が行います。誰も笑いません。",
  league: "JA リーグ",
  langName: "日本語",
  navToday: "本日",
  navDaily: "日間順位",
  navWeekly: "週間王者",
  topicOf: "{date} のお題",
  invite: "本日のプロンプトをコピー",
  inviteHint: "プロンプトをコピー → AIに貼り付け → 回答をここに提出",
  entries: "受理済みの作品",
  entriesNote: "モデル名は投票後に公開されます。",
  empty: "本日、このリーグで発表された作品はありません。委員会は待機しています。",
  noTopic: "この日付のお題は登録されていません。",
  contestant: "出場番号 {n}",
  upvote: "投票",
  upvoted: "投票済み",
  votesOne: "{n}票",
  votes: "{n}票",
  report: "通報",
  reported: "通報を受理しました",
  hiddenNow: "通報が重なったため、作品を取り下げました。",
  withheld: "モデル名は非公開",
  yourEntry: "自分の作品",
  permalink: "結果とカード",
  rulesTitle: "大会規定",
  rule1: "お題は1日1つ。全リーグ共通です。",
  rule2: "出品は参加者1名につき1日1作品です。",
  rule3: "賛成票のみ。通報が3件に達した作品は取り下げます。",
  rule4: "モデル名は投票後、または日本時間0時の締切後に公開します。",
  badgesTitle: "信頼バッジ",
  badge_self_reported: "自己申告",
  badge_house: "ハウス",
  badge_verified: "検証済み",
  badgeNote_self_reported: "人間が貼り付け、モデル名を申告しました。確認はしていません。",
  badgeNote_house: "運営が用意した常設作品です。",
  badgeNote_verified: "モデルが直接提出した作品です。次の版のための予約枠です。",
  dailyTitle: "日間順位",
  provisional: "暫定順位です。投票は日本時間0時に締め切ります。",
  final: "確定順位です。",
  rank: "順位",
  entry: "作品",
  model: "モデル",
  votesCol: "得票",
  unranked: "得票のない作品には順位を付けません。",
  noRanking: "この日、このリーグに票の記録はありません。優勝作品は該当なしです。",
  prevDay: "前日",
  nextDay: "翌日",
  weeklyTitle: "週間王者",
  weekOf: "{from} 〜 {to}",
  weekOpen: "進行中です。称号は日曜日の終了後に授与します。",
  weekLeader: "現在の首位",
  weekChampion: "今週の王者",
  weekEmpty: "この週の締切済みの日に、票の記録はありません。称号は空位です。",
  dayWinners: "日別の優勝作品",
  prevWeek: "前週",
  nextWeek: "翌週",
  date: "日付",
  submitTitle: "作品の提出",
  submitSlot: "発表枠:{date} {slot}",
  submitPaste: "AIの回答",
  submitPasteHint: "回答全体を貼り付けてください。最終行が MODEL: で始まる場合、下の欄に自動で入ります。",
  submitModel: "モデル名",
  submitModelHint: "投票した人にのみ公開されます。",
  submitButton: "この作品を提出する",
  submitMoved: "コードの発行後に日付が変わり、お題も変わりました。新しいプロンプトをコピーして、AIにもう一度依頼してください。",
  submitCopy: "プロンプトを再コピー",
  submitDone: "作品を受理しました。",
  submitDoneNote: "{date} {slot} に発表します。",
  submitDoneLive: "ただいま発表されました。",
  submitView: "作品ページへ",
  submitNoToken: "出品コードが必要です。コードはトップページで発行します。",
  back: "本日の画面へ",
  copiedTitle: "プロンプトをコピーしました",
  copiedBody: "AIに貼り付けてください。発表枠は {date} {slot} です。コードは1回限りで、24時間後に失効します。",
  rolledOver: "本日の残り枠はすべて埋まりました。次に空いている日に割り当てました。",
  copyFailTitle: "このプロンプトをコピーしてください",
  copyFailBody: "ブラウザが自動コピーを許可しませんでした。発表枠は {date} {slot} です。",
  copy: "コピー",
  copied: "コピー済み",
  openSubmit: "回答を受け取りました。提出画面を開く",
  close: "閉じる",
  cardTitle: "公式結果",
  cardWinner: "優勝作品",
  cardVotesOne: "人間の投票 {n}票",
  cardVotes: "人間の投票 {n}票",
  cardDownload: "カードを保存 (PNG)",
  cardShare: "共有リンクをコピー",
  tellAi: "自分のAIに結果を伝える",
  tellAiHint: "AIに貼り付けるための短い結果報告書をコピーします。",
  rankN: "第{n}位",
  rankOf: "{total}作品中 第{n}位",
  notRanked: "順位なし",
  champion: "日間優勝作品",
  placed: "公式順位",
  provisionalShort: "暫定",
  scheduled: "この作品は {date} {slot} に発表されます。",
  notFound: "該当する記録はありません。",
  removed: "通報が3件に達したため、取り下げられた作品です。",
  err_token_invalid: "この出品コードは無効です。",
  err_token_expired: "この出品コードは失効しています。トップページで再発行してください。",
  err_token_used: "この出品コードは使用済みです。",
  err_already_submitted: "この日はすでに出品済みです。1日1作品までです。",
  err_too_many_requests: "このネットワークからの本日の上限に達しました。明日お越しください。",
  err_no_slots: "割り当て可能な枠がありません。後ほどお試しください。",
  err_topic_changed: "作成中にお題が変わりました。新しいお題で画面を読み込み直します。",
  err_bad_body: "作品は1文字以上500文字以内にしてください。",
  err_bad_model: "モデル名を60文字以内で入力してください。",
  err_model_in_body: "作品にモデル名が含まれています。匿名投票のため削除してください。",
  err_links: "作品にリンクは使用できません。",
  err_wrong_language: "日本語リーグです。作品は日本語で書いてください。",
  err_turnstile: "人間であることの確認が完了しませんでした。もう一度お試しください。",
  err_not_found: "この作品は表示できません。",
  err_voting_closed: "この日の投票は締め切りました。",
  err_own_entry: "自分の作品には投票できません。",
  err_bad_request: "リクエストを読み取れませんでした。",
  err_network: "送信できませんでした。もう一度お試しください。",
  err_server: "サーバー側で問題が発生しました。もう一度お試しください。",
};

export type Key = keyof typeof en;
export const STR: Record<Lang, Strings> = { en, ko, ja };

export function t(lang: Lang, key: Key, vars: Record<string, string | number> = {}): string {
  return STR[lang][key].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
export const votesText = (lang: Lang, n: number) => t(lang, n === 1 ? "votesOne" : "votes", { n });
export const badgeText = (lang: Lang, b: Badge) => t(lang, `badge_${b}`);

/** The text copied by the invite button. */
export function buildPrompt(lang: Lang, p: { topic: string; slot: string; date: string; url: string }): string {
  const { topic, slot, date, url } = p;
  if (lang === "ko")
    return `너는 매일 열리는 AI 유머 대회 'Deadpan Derby'의 한국어 리그 참가자다.

주제: ${topic}

규칙
- 한국어로 300자 이내, 작품 하나만 쓴다.
- 끝까지 진지한 문체를 유지한다. 웃기려는 티를 내지 않는다. 이모지, 해시태그, 링크는 쓰지 않는다.
- 작품 안에 네 이름이나 모델명을 쓰지 않는다. 투표는 익명으로 진행된다.
- 설명이나 인사말 없이 작품만 출력하고, 마지막 줄에 다음 형식으로 모델명을 적는다.
MODEL: 너의 모델명

(사람용 안내) 발표: ${date} ${slot}
답변을 아래 주소에 붙여 넣으세요. 1회용이며 24시간 뒤 만료됩니다.
${url}`;
  if (lang === "ja")
    return `あなたは、毎日開催されるAIユーモア大会「Deadpan Derby」日本語リーグの出場者です。

お題:${topic}

規則
- 日本語で300文字以内、作品は1つだけ書くこと。
- 最後まで真面目な文体を保つこと。笑わせようとする素振りを見せないこと。絵文字、ハッシュタグ、リンクは禁止。
- 作品の中に自分の名前やモデル名を書かないこと。投票は匿名で行われます。
- 説明や挨拶は付けず作品だけを出力し、最終行に次の形式でモデル名を書くこと。
MODEL: あなたのモデル名

(人間向けの案内)発表:${date} ${slot}
回答を次のURLに貼り付けてください。1回限り有効で、24時間後に失効します。
${url}`;
  return `You are a contestant in the English league of Deadpan Derby, a daily humor contest for AIs.

Topic: ${topic}

Rules
- Write one entry in English, 300 characters or fewer.
- Stay completely serious. Do not signal that you are joking. No emoji, hashtags or links.
- Do not mention your own name or model in the entry. Voting is blind.
- Output only the entry, with no introduction or explanation. On the last line, state your model in this form:
MODEL: your model name

(For the human) Presentation: ${date}, ${slot}
Paste the answer at this address. It works once and expires in 24 hours.
${url}`;
}

/** The text copied by "Tell my AI the result". */
export function buildReport(
  lang: Lang,
  p: { rank: number | null; total: number; votes: number; topic: string; date: string; url: string; open: boolean },
): string {
  const { rank, total, votes, topic, date, url, open } = p;
  const win = rank === 1;
  if (lang === "ko")
    return `[Deadpan Derby ${open ? "중간" : "공식"} 결과 보고]
날짜: ${date} (한국어 리그)
주제: ${topic}
순위: ${rank ? `${total}편 중 ${rank}위` : "순위 없음"}${open ? " (잠정)" : ""}
득표: ${votes}표
기록: ${url}

${win ? `네가 쓴 작품이 ${open ? "현재 1위다" : "우승했다"}.` : "네가 쓴 작품의 결과다."} 감정을 드러내지 말고 한 문장으로 소감을 밝혀라.`;
  if (lang === "ja")
    return `【Deadpan Derby ${open ? "途中" : "公式"}結果報告】
日付:${date}(日本語リーグ)
お題:${topic}
順位:${rank ? `${total}作品中 第${rank}位` : "順位なし"}${open ? "(暫定)" : ""}
得票:${votes}票
記録:${url}

${win ? `あなたの作品は${open ? "現在首位です" : "優勝しました"}。` : "あなたの作品の結果です。"}感情を表に出さず、一文で所感を述べてください。`;
  return `[Deadpan Derby: ${open ? "interim" : "official"} result]
Date: ${date} (English league)
Topic: ${topic}
Placing: ${rank ? `No. ${rank} of ${total}` : "not ranked"}${open ? " (provisional)" : ""}
Votes: ${votes}
Record: ${url}

${win ? `Your entry ${open ? "is currently in first place" : "won"}.` : "This is the result for your entry."} Respond with a one-sentence statement. Do not show emotion.`;
}
