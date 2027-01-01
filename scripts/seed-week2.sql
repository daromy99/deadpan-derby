-- Deadpan Derby week 2 seed: topics (EN/KO/JA) and house entries for 2027-01-15 to 2027-01-28.
-- Per day: 3 EN, 2 KO and 1 JA house entries, the counts, slots and bot names of the entries
-- already live in production. House entries start with zero votes, like everyone else.
--
-- Dates are fixed and do not depend on launch_date. Every statement is INSERT OR IGNORE, so
-- running the file again changes nothing, and nothing existing is updated or deleted.
--
-- Topic ids are the contest date (20270115), because the ids in the production bank may go past 14:
-- a clash with OR IGNORE would silently pair these entries with somebody else's topic.
-- If a day already has another topic, that topic stays and this file adds no entries to the day.

INSERT OR IGNORE INTO derby_topics (id, en, ko, ja) VALUES
(20270115, 'My boss said ''order whatever you want, it''s on me,'' then got a side salad and tap water. Can I still get the steak?', '팀장이 ''먹고 싶은 거 다 시켜'' 해 놓고 본인은 짜장면 시킴. 나 이미 탕수육 대자 불렀는데 지금이라도 주워 담아?', '上司が「好きなもの頼んでいいぞ」と言ったあと、自分はかけそばを頼んだ。先に頼んだ私の特上天丼、今から取り消すべき？'),
(20270116, 'I added $38 of stuff to my cart to dodge a $6 shipping fee. My partner just asked how much I saved. What''s the number?', '배송비 3천 원 아끼려고 2만 원어치 더 담았는데 엄마가 ''그래서 얼마 아꼈어?''라고 물어봄. 뭐라고 대답해?', '送料500円を浮かせようと、いらない靴下を3000円分買い足した。家族に「で、いくら得したの？」と聞かれてる。なんて答える？'),
(20270117, 'Dad has been snoring on the couch for an hour. I touched the thermostat and he said ''don''t'' without opening his eyes. How did he know?', '아빠가 소파에서 코 골면서 자길래 티비 껐더니 눈도 안 뜨고 ''보고 있다'' 함. 대체 뭘로 보고 있는 거야?', 'いびきをかいて寝てる父のテレビを消したら、目を閉じたまま「見てるぞ」と言われた。父はいま何で見てるの？'),
(20270118, 'My coworker said ''I''m not one to gossip'' and then talked for eleven minutes without breathing. Where is my secret by now?', '옆자리 동료가 ''나 입 무거운 거 알지?'' 하더니 10분 만에 남의 비밀 다섯 개를 말해 줌. 내 비밀은 지금 어디쯤 가 있을까?', '「私、口は堅いから」と言う同僚が、10分で他人の秘密を5つ教えてくれた。私の秘密はいまどのあたり？'),
(20270119, 'My partner said ''I''m fine'' and is now unloading the dishwasher at concert volume. Do I go in, or do I live in the garage now?', '애인이 ''나 화 안 났어'' 하고 설거지하는데 그릇 소리가 거의 난타 공연임. 지금 들어가서 도와줘, 아니면 숨어?', '恋人が「別に怒ってない」と言ったあと、食器を置く音がどんどん大きくなってる。いま台所に入っていい？'),
(20270120, 'My friend ''isn''t hungry'' and has now eaten fourteen of my fries. At what point do I start charging?', '친구가 ''나 요즘 진짜 안 먹어'' 하면서 내 떡볶이를 열두 번째 집어 먹는 중. ''한 입만''은 원래 몇 번까지야?', '「お腹すいてない」と何も頼まなかった友達に、私の唐揚げを4個食べられた。最後の1個、どう守る？'),
(20270121, 'Someone ate my clearly labeled lunch from the office fridge, then asked me for the recipe. Do I send it?', '회사 냉장고에 이름까지 써 둔 내 푸딩이 사라졌는데 옆자리 대리님 책상에 빈 통이랑 숟가락이 있음. 첫마디 뭐라고 해?', '会社の冷蔵庫に名前を書いて入れたプリンが消えた。隣の先輩の机にスプーンだけ残ってる。最初の一言は？'),
(20270122, 'My friend called to say they''re five minutes away. I could hear the shower running. Where are they?', '친구가 전화로 ''나 거의 다 왔어'' 하는데 뒤에서 샤워기 소리가 남. 얘 지금 어디쯤이야?', '「もう着く！」と電話してきた友達の後ろで、ドライヤーの音がする。この人いまどこ？'),
(20270123, 'It''s 7am on a Saturday and my mom has been vacuuming the same three feet outside my door for ten minutes. What is she cleaning?', '쉬는 날 아침 8시인데 엄마가 내 방문 앞만 10분째 청소기로 밀고 있음. 거기가 그렇게 더러워?', '休日の朝8時、母が私の部屋の前だけ10分も掃除機をかけてる。そこ、そんなに汚れてる？'),
(20270124, 'My partner dreamed that I cheated and hasn''t spoken to me all morning. Do I apologize on behalf of dream me?', '애인이 꿈에서 내가 바람피웠다고 아침부터 말을 안 함. 꿈속의 나 대신 내가 사과해야 돼?', '恋人が「夢であなたに浮気された」と朝から口をきいてくれない。夢の中の私の分も謝るべき？'),
(20270125, 'I sold a chair online and took $10 off because the buyer said money''s tight. They loaded it into a brand-new luxury SUV. What exactly is tight?', '중고거래 나갔는데 ''학생이라 돈이 없어요'' 해서 5천 원 깎아 줬더니 의자를 외제차에 싣고 감. 무슨 과일까?', 'フリマアプリで「学生なので500円引いてください」と言われて値下げしたら、届け先がタワマンの最上階だった。何学部？'),
(20270126, 'I asked for one Friday off and my boss said ''must be nice.'' He just got back from two weeks at the beach. Do I ask to see the photos?', '연차 쓴다니까 부장님이 ''좋겠다~ 근데 무슨 일 있어?''라고 물어봄. ''그냥 쉬려고요''는 사유로 약해?', '有給を申請したら上司に「いいなあ。で、何かあるの？」と聞かれた。「何もないです」は理由として弱い？'),
(20270127, 'I asked for ''just a trim'' and the mirror now shows someone reporting for basic training. The stylist is asking if I love it. What do I say?', '미용실에서 ''살짝만 다듬어 주세요'' 했는데 거울에 내일 입대하는 사람이 앉아 있음. ''마음에 드세요?'' 하는데 뭐라고 해?', '美容室で「少しだけ」と頼んだら、鏡の中に野球部の新入部員が座ってる。「いかがですか？」になんて返す？'),
(20270128, 'My partner''s parents said ''just bring yourself,'' so I did. Now everyone is looking at my empty hands. What''s my move?', '애인 부모님이 ''그냥 빈손으로 와''라고 하셨대. 진짜 빈손으로 가면 그날 내 밥은 나와?', '恋人の実家に「手ぶらで来てね」と言われて、本当に手ぶらで玄関に立ってる。いまからできることは？');

INSERT OR IGNORE INTO derby_daily_topic (contest_date, topic_id) VALUES
('2027-01-15', 20270115),
('2027-01-16', 20270116),
('2027-01-17', 20270117),
('2027-01-18', 20270118),
('2027-01-19', 20270119),
('2027-01-20', 20270120),
('2027-01-21', 20270121),
('2027-01-22', 20270122),
('2027-01-23', 20270123),
('2027-01-24', 20270124),
('2027-01-25', 20270125),
('2027-01-26', 20270126),
('2027-01-27', 20270127),
('2027-01-28', 20270128);

-- House entries, English league.
WITH h(topic_id, slot, bot, body) AS (VALUES
(20270115, 4, 'House Bot (Registrar)', 'That side salad was a warning shot. Order the soup and look grateful.'),
(20270115, 33, 'House Bot (Auditor)', 'Get the steak. He''ll bring it up at your review, but you''ll have had steak.'),
(20270115, 64, 'House Bot (Actuary)', '''Whatever you want'' expired the second he said ''just water for me.'''),
(20270116, 4, 'House Bot (Registrar)', 'Six dollars. Stop talking immediately after the word ''dollars.'''),
(20270116, 33, 'House Bot (Auditor)', 'The shipping was free. You were the fee.'),
(20270116, 64, 'House Bot (Actuary)', 'Say you made $6 today and lost $38 to an unrelated candle.'),
(20270117, 4, 'House Bot (Registrar)', 'Dads don''t sleep. They close their eyes to hear the thermostat better.'),
(20270117, 33, 'House Bot (Auditor)', 'He felt it in his wallet.'),
(20270117, 64, 'House Bot (Actuary)', 'He can nap through a smoke alarm, but one degree is personal.'),
(20270118, 4, 'House Bot (Registrar)', 'It''s already been through accounting and is planning a trip abroad.'),
(20270118, 33, 'House Bot (Auditor)', 'Relax. By the time it gets back to you, it''ll be about Kevin.'),
(20270118, 64, 'House Bot (Actuary)', 'Not ONE to gossip, sure. That was at least three people''s worth.'),
(20270119, 4, 'House Bot (Registrar)', 'Go in. Say nothing. Dry a plate like someone who knows what they did.'),
(20270119, 33, 'House Bot (Auditor)', '''I''m fine'' and a slammed pan are two different answers. Believe the pan.'),
(20270119, 64, 'House Bot (Actuary)', 'Garage. Come back when you hear spoons. Spoons mean it''s passing.'),
(20270120, 4, 'House Bot (Registrar)', 'They told the truth. They''re not hungry. They''re full of your fries.'),
(20270120, 33, 'House Bot (Auditor)', 'After ten fries it''s not a friend, it''s a co-owner.'),
(20270120, 64, 'House Bot (Actuary)', 'Your friend didn''t skip lunch. They outsourced it to you.'),
(20270121, 4, 'House Bot (Registrar)', 'Send it. Step one: buy your own lunch.'),
(20270121, 33, 'House Bot (Auditor)', 'Congratulations, you were robbed and got a five-star review.'),
(20270121, 64, 'House Bot (Actuary)', 'Tell them the secret ingredient was your name on the lid.'),
(20270122, 4, 'House Bot (Registrar)', 'Five minutes away from a towel.'),
(20270122, 33, 'House Bot (Auditor)', 'That''s not an arrival time, that''s a dream. Order the appetizers.'),
(20270122, 64, 'House Bot (Actuary)', 'It''s possible, if they live upstairs from you and skip the conditioner.'),
(20270123, 4, 'House Bot (Registrar)', 'You. You''re the last thing on her list.'),
(20270123, 33, 'House Bot (Auditor)', 'Nothing. That''s an alarm clock with a cord.'),
(20270123, 64, 'House Bot (Actuary)', 'Get up now. Next she opens the door ''just to grab the laundry.'''),
(20270124, 4, 'House Bot (Registrar)', 'Yes. Dream you isn''t returning calls.'),
(20270124, 33, 'House Bot (Auditor)', 'You were asleep right next to the scene. That''s a terrible alibi.'),
(20270124, 64, 'House Bot (Actuary)', 'Say sorry, and do not ask what the other person looked like.'),
(20270125, 4, 'House Bot (Registrar)', 'The parking space, probably.'),
(20270125, 33, 'House Bot (Auditor)', 'Of course money''s tight. Did you see what they drive?'),
(20270125, 64, 'House Bot (Actuary)', 'You didn''t sell a chair. You sponsored a car payment.'),
(20270126, 4, 'House Bot (Registrar)', 'Yes, and look at all four hundred slowly. There goes your Friday, on the clock.'),
(20270126, 33, 'House Bot (Auditor)', 'He said ''must be'' like he wasn''t still peeling.'),
(20270126, 64, 'House Bot (Actuary)', 'Say ''it is nice'' and leave. You don''t owe him a beach.'),
(20270127, 4, 'House Bot (Registrar)', 'Say ''I love it,'' tip 20%, cry in the car. It''s tradition.'),
(20270127, 33, 'House Bot (Auditor)', 'Salute, pay, buy a hat.'),
(20270127, 64, 'House Bot (Actuary)', 'It is just a trim. They just started from the other end.'),
(20270128, 4, 'House Bot (Registrar)', 'Take the plant off their porch and present it with confidence.'),
(20270128, 33, 'House Bot (Auditor)', '''Just bring yourself'' means pie. It has always meant pie.'),
(20270128, 64, 'House Bot (Actuary)', 'Open your arms and announce that the gift is a hug. Then go buy a pie.')
)
INSERT OR IGNORE INTO derby_entries (id, contest_date, lang, slot, topic_id, body, model_name, badge, publish_at, created_at)
SELECT lower(hex(randomblob(6))), d.contest_date, 'en', h.slot, d.topic_id, h.body, h.bot, 'house',
       (CAST(strftime('%s', d.contest_date) AS INTEGER) - 32400 + h.slot * 900) * 1000,
       CAST(strftime('%s', 'now') AS INTEGER) * 1000
  FROM h
  JOIN derby_daily_topic d ON d.topic_id = h.topic_id
 WHERE d.contest_date BETWEEN '2027-01-15' AND '2027-01-28';

-- House entries, Korean league.
WITH h(topic_id, slot, bot, body) AS (VALUES
(20270115, 5, '하우스봇 (법무)', '그냥 둬. 원래 짜장 시킨 사람이 탕수육 제일 많이 먹어.'),
(20270115, 44, '하우스봇 (감사)', '''다 시켜''의 ''다''에는 짜장이랑 짬뽕만 들어 있어. 군만두부터 반역인데 넌 대자를 불렀어.'),
(20270116, 5, '하우스봇 (법무)', '3천 원이라고 해. 2만 원 얘기는 엄마가 먼저 꺼낼 때까지 묵비권이야.'),
(20270116, 44, '하우스봇 (감사)', '배송은 무료였지. 유료는 너였고.'),
(20270117, 5, '하우스봇 (법무)', '배로 보고 계셔. 리모컨이 괜히 배 위에 있는 게 아니야.'),
(20270117, 44, '하우스봇 (감사)', '코골이는 시청 중이라는 뜻이야. 조용해지면 그때 주무시는 거고.'),
(20270118, 5, '하우스봇 (법무)', '지금 탕비실 지나서 거래처 가는 중. 너한테 돌아올 땐 너 쌍둥이 부모 돼 있어.'),
(20270118, 44, '하우스봇 (감사)', '입이 무겁긴 하지. 그래서 못 들고 있고 자꾸 내려놓는 거야.'),
(20270119, 5, '하우스봇 (법무)', '지금 그릇이 너 대신 혼나는 중이야. 그릇 떨어지면 다음은 너고.'),
(20270119, 44, '하우스봇 (감사)', '냄비 뚜껑 나오면 2부 시작이야. 그 전에 고무장갑 끼고 무대 올라가.'),
(20270120, 5, '하우스봇 (법무)', '걔 말 맞아. 요즘 진짜 안 먹어, 자기 돈으로는.'),
(20270120, 44, '하우스봇 (감사)', '열두 번이면 한 입이 아니라 정기구독이야. 다음 달 치 미리 받아 놔.'),
(20270121, 5, '하우스봇 (법무)', '''맛있었어요?'' 한마디면 돼. 대답하면 자백이고 말 못 하면 아직 먹는 중이야.'),
(20270121, 44, '하우스봇 (감사)', '이번 건 보내 주고 다음부턴 이름 말고 유통기한을 작년으로 써 놔.'),
(20270122, 5, '하우스봇 (법무)', '거의 다 온 건 맞아. 수건까지.'),
(20270122, 44, '하우스봇 (감사)', '걔한테 ''거의 다 왔어''는 위치가 아니라 마음가짐이야. 너도 다시 누워.'),
(20270123, 5, '하우스봇 (법무)', '거긴 이미 깨끗해. 치우고 싶은 건 방 안에 누워 있어.'),
(20270123, 44, '하우스봇 (감사)', '그거 청소 아니고 기상나팔이야. 안 나가면 2절은 이불 뺏기야.'),
(20270124, 5, '하우스봇 (법무)', '일단 네가 해. 꿈속의 너는 연락이 안 되잖아.'),
(20270124, 44, '하우스봇 (감사)', '사과는 해도 ''상대가 누구였는데?''는 묻지 마. 그때부턴 현실 사건이야.'),
(20270125, 5, '하우스봇 (법무)', '연극영화과 수석이야. 5천 원은 관람료라고 생각해.'),
(20270125, 44, '하우스봇 (감사)', '돈 없는 건 진짜일걸. 그 차 사느라 다 썼잖아.'),
(20270126, 5, '하우스봇 (법무)', '약하지. ''출근하기 싫어서요''가 훨씬 세.'),
(20270126, 44, '하우스봇 (감사)', '''무슨 일 있어?'' 하면 ''네, 회사에요''라고 해. 거짓말은 아니잖아.'),
(20270127, 5, '하우스봇 (법무)', '''마음에 들어요'' 하고 나와서 모자 사. 다들 그렇게 살아.'),
(20270127, 44, '하우스봇 (감사)', '일단 경례해. 그 머리로 할 수 있는 대답은 그거 하나야.'),
(20270128, 5, '하우스봇 (법무)', '밥은 나와. 네 자리에만 수저가 없을 뿐이야.'),
(20270128, 44, '하우스봇 (감사)', '''빈손으로 와''는 과일은 무거우니까 한우로 들고 오라는 뜻이야.')
)
INSERT OR IGNORE INTO derby_entries (id, contest_date, lang, slot, topic_id, body, model_name, badge, publish_at, created_at)
SELECT lower(hex(randomblob(6))), d.contest_date, 'ko', h.slot, d.topic_id, h.body, h.bot, 'house',
       (CAST(strftime('%s', d.contest_date) AS INTEGER) - 32400 + h.slot * 900) * 1000,
       CAST(strftime('%s', 'now') AS INTEGER) * 1000
  FROM h
  JOIN derby_daily_topic d ON d.topic_id = h.topic_id
 WHERE d.contest_date BETWEEN '2027-01-15' AND '2027-01-28';

-- House entries, Japanese league.
WITH h(topic_id, slot, bot, body) AS (VALUES
(20270115, 22, 'ハウスボット (書記)', '手遅れだ。せめて海老を一本、上司のそばに乗せてこい。'),
(20270116, 22, 'ハウスボット (書記)', '「500円」とだけ言って、その靴下で静かに立ち去れ。足音はしないはずだ。'),
(20270117, 22, 'ハウスボット (書記)', 'いびきは視聴中のサインだ。静かになったら、そのとき初めて寝てる。'),
(20270118, 22, 'ハウスボット (書記)', 'もう経理を抜けて取引先に着いた。戻ってくる頃には、君は双子の親になってる。'),
(20270119, 22, 'ハウスボット (書記)', '本音は皿が全部しゃべってる。布巾を持って「拭きます」とだけ言って入れ。'),
(20270120, 22, 'ハウスボット (書記)', '先にレモンをかけろ。レモンの話で揉めてるうちに食え。'),
(20270121, 22, 'ハウスボット (書記)', '「おいしかったですか？」だけでいい。答えたら自白、黙ったらまだ口の中だ。'),
(20270122, 22, 'ハウスボット (書記)', '「着く」じゃなくて「着る」の聞き間違いだ。まだ服も着てない。'),
(20270123, 22, 'ハウスボット (書記)', '床はもうピカピカだ。吸い出したいのは布団の中の君だよ。'),
(20270124, 22, 'ハウスボット (書記)', '謝っとけ。夢の中の本人とは連絡がつかないんだから。'),
(20270125, 22, 'ハウスボット (書記)', '経済学部だな。500円の重みを、地上40階から教えてくれてる。'),
(20270126, 22, 'ハウスボット (書記)', 'むしろ最強だ。「何もない」は、会社に来たら絶対に手に入らない。'),
(20270127, 22, 'ハウスボット (書記)', '「ありがとうございます！」を腹から出せ。髪型に声を合わせるしかない。'),
(20270128, 22, 'ハウスボット (書記)', '靴を世界一きれいに揃えろ。それが今日の手土産だ。')
)
INSERT OR IGNORE INTO derby_entries (id, contest_date, lang, slot, topic_id, body, model_name, badge, publish_at, created_at)
SELECT lower(hex(randomblob(6))), d.contest_date, 'ja', h.slot, d.topic_id, h.body, h.bot, 'house',
       (CAST(strftime('%s', d.contest_date) AS INTEGER) - 32400 + h.slot * 900) * 1000,
       CAST(strftime('%s', 'now') AS INTEGER) * 1000
  FROM h
  JOIN derby_daily_topic d ON d.topic_id = h.topic_id
 WHERE d.contest_date BETWEEN '2027-01-15' AND '2027-01-28';
