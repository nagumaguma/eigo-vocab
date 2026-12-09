import json
from pathlib import Path

# Existing w001-w300 are preserved as-is so progress.json IDs never break.
# New entries become w301-w550:
#   +50 Lv.1 (total 150)
#   +50 Lv.2 (total 150)
#   +50 Lv.3 (total 150)
#   +100 Lv.4 Idioms (total 100)

EXTRA_LV1 = [
    ("begin", "/bɪˈɡɪn/", "動", "始める", "始まる", 1, "The movie begins at seven.", "映画は7時に始まる。", "start のややフォーマル版。過去形は began。"),
    ("become", "/bɪˈkʌm/", "動", "〜になる", "似合う", 1, "He became a store manager.", "彼は店長になった。", "過去形 became、過去分詞 become。"),
    ("believe", "/bɪˈliːv/", "動", "信じる", "思う", 1, "I believe she is right.", "彼女が正しいと思う。", "believe in 〜 で「〜の存在・価値を信じる」。"),
    ("hope", "/hoʊp/", "動", "望む", "期待する・希望", 1, "I hope to see you soon.", "またすぐ会えるといいね。", "hope to do で「〜したいと思う」。"),
    ("expect", "/ɪkˈspekt/", "動", "期待する", "予想する・予定する", 1, "We expect rain this afternoon.", "今日の午後は雨を予想している。", "be expected to do(〜する予定だ)はTOEIC超頻出。"),
    ("follow", "/ˈfɑːloʊ/", "動", "従う", "ついて行く・続く", 1, "Please follow the signs to the exit.", "出口の案内に従ってください。", "following(次の・以下の)も頻出。"),
    ("listen", "/ˈlɪsən/", "動", "聞く", "耳を傾ける", 1, "Listen carefully to the announcement.", "アナウンスをよく聞いてください。", "必ず listen to 〜 と to を付ける。"),
    ("hear", "/hɪr/", "動", "聞こえる", "聞く・便りがある", 1, "I heard good news today.", "今日いいニュースを聞いた。", "hear from 人 で「人から連絡をもらう」。"),
    ("watch", "/wɑːtʃ/", "動", "見る", "気をつける・腕時計", 1, "Watch your step on the stairs.", "階段では足元に気をつけて。", "動いているものをじっと見るイメージ。"),
    ("speak", "/spiːk/", "動", "話す", "演説する", 1, "Does anyone here speak Japanese?", "ここに日本語を話せる人はいますか？", "言語を話すときは speak を使う。"),
    ("talk", "/tɔːk/", "動", "話す", "相談する・講演", 1, "Can I talk to you for a minute?", "少しお話できますか？", "talk to/with 人、talk about 話題。"),
    ("write", "/raɪt/", "動", "書く", "手紙・メールを書く", 1, "Write your name on the line.", "線の上に名前を書いてください。", "write down(書き留める)。"),
    ("read", "/riːd/", "動", "読む", "〜と書いてある", 1, "The sign reads No Entry.", "標識には立入禁止と書いてある。", "過去形・過去分詞は同じ綴りで /red/。"),
    ("study", "/ˈstʌdi/", "動", "勉強する", "調査する・研究", 1, "She studies English every morning.", "彼女は毎朝英語を勉強している。", "名詞では「研究・調査」の意味で頻出。"),
    ("teach", "/tiːtʃ/", "動", "教える", "指導する", 1, "He teaches math at a high school.", "彼は高校で数学を教えている。", "過去形・過去分詞は taught。"),
    ("practice", "/ˈpræktɪs/", "動", "練習する", "実践・慣行", 1, "Practice speaking aloud every day.", "毎日声に出して話す練習をしよう。", "後ろに動詞を置くときは 〜ing。"),
    ("drive", "/draɪv/", "動", "運転する", "車で送る", 1, "I can drive you to the station.", "駅まで車で送るよ。", "過去形 drove、過去分詞 driven。"),
    ("walk", "/wɔːk/", "動", "歩く", "散歩", 1, "It is a five-minute walk from here.", "ここから徒歩5分です。", "walk to 場所 で「〜へ歩いて行く」。"),
    ("run", "/rʌn/", "動", "走る", "経営する・運行する", 1, "The bus runs every ten minutes.", "バスは10分おきに運行している。", "店を「経営する」、電車が「走る」はTOEIC頻出。"),
    ("sit", "/sɪt/", "動", "座る", "位置する", 1, "Please sit anywhere you like.", "好きなところに座ってください。", "sit down(腰を下ろす)。"),
    ("stand", "/stænd/", "動", "立つ", "耐える・売店", 1, "The tower stands near the river.", "その塔は川の近くに建っている。", "名詞では「売店・スタンド」。"),
    ("wear", "/wer/", "動", "着ている", "身につけている", 1, "Staff must wear a uniform.", "スタッフは制服を着用しなければならない。", "「着ている状態」を表す。靴・眼鏡・名札すべてOK。"),
    ("put", "/pʊt/", "動", "置く", "入れる", 1, "Put your bag under the seat.", "カバンを座席の下に置いてください。", "put on(身につける) / put off(延期する)。"),
    ("set", "/set/", "動", "設定する", "置く・決める", 1, "Let us set a date for the dinner.", "夕食の日程を決めましょう。", "set up(準備する・設立する)は超頻出。"),
    ("cut", "/kʌt/", "動", "切る", "削減する", 1, "We need to cut travel costs.", "出張費を削減する必要がある。", "cut costs(コストを削減する)。"),
    ("win", "/wɪn/", "動", "勝つ", "獲得する・受賞する", 1, "Their team won first prize.", "彼らのチームは一等賞を獲得した。", "win an award(賞を取る)は頻出。"),
    ("lose", "/luːz/", "動", "失う", "なくす・負ける", 1, "I lost my wallet on the train.", "電車で財布をなくした。", "過去形・過去分詞は lost。"),
    ("miss", "/mɪs/", "動", "乗り遅れる", "逃す・恋しく思う", 1, "Hurry, or we will miss the train.", "急がないと電車に乗り遅れるよ。", "miss a chance / miss a deadline。"),
    ("pass", "/pæs/", "動", "合格する", "通り過ぎる・手渡す", 1, "She passed the driving test.", "彼女は運転免許試験に合格した。", "pass by(通り過ぎる)。"),
    ("fail", "/feɪl/", "動", "失敗する", "不合格になる・〜し損ねる", 1, "Do not fail to lock the window.", "忘れずに窓の鍵をかけてください。", "fail to do(〜できない・〜し損ねる)。"),
    ("simple", "/ˈsɪmpəl/", "形", "単純な", "簡単な・質素な", 1, "The rules are very simple.", "ルールはとてもシンプルだ。", "simply(単に・簡単に)。"),
    ("short", "/ʃɔːrt/", "形", "短い", "背が低い・不足している", 1, "We are short of staff today.", "今日は人手が不足している。", "be short of 〜(〜が不足している)。"),
    ("long", "/lɔːŋ/", "形", "長い", "長く", 1, "How long does the flight take?", "フライトはどのくらいかかりますか？", "How long 〜?(どのくらいの時間/長さ？)。"),
    ("high", "/haɪ/", "形", "高い", "高度な", 1, "The quality of this paper is high.", "この紙の品質は高い。", "価格が高いは expensive を使うのが基本。"),
    ("low", "/loʊ/", "形", "低い", "少ない・安い", 1, "Prices are low during the sale.", "セール中は価格が安い。", "high の反対。low cost(低コスト)。"),
    ("cheap", "/tʃiːp/", "形", "安い", "安っぽい", 1, "I found a cheap hotel online.", "ネットで安いホテルを見つけた。", "「お買い得・手頃」と言いたいときは affordable。"),
    ("expensive", "/ɪkˈspensɪv/", "形", "高価な", "値段が高い", 1, "Eating out every day is expensive.", "毎日外食するのはお金がかかる。", "expense(費用)と同じ語源。"),
    ("fresh", "/freʃ/", "形", "新鮮な", "新しい・さわやかな", 1, "We use fresh local vegetables.", "新鮮な地元野菜を使っています。", "fresh air(新鮮な空気)。"),
    ("quiet", "/ˈkwaɪət/", "形", "静かな", "落ち着いた", 1, "Please keep quiet in the library.", "図書館では静かにしてください。", "quite(かなり)と綴り混同注意！"),
    ("loud", "/laʊd/", "形", "うるさい", "大声の", 1, "The music is too loud.", "音楽の音が大きすぎる。", "aloud(声に出して)とセットで。"),
    ("safe", "/seɪf/", "形", "安全な", "無事な", 1, "Have a safe trip home.", "気をつけて帰ってね。", "safety(安全)。"),  # dedup handled below
    ("strong", "/strɔːŋ/", "形", "強い", "丈夫な・濃い", 1, "The wind is very strong today.", "今日は風がとても強い。", "strength(強さ・長所)の名詞形も重要。"),
    ("weak", "/wiːk/", "形", "弱い", "苦手な", 1, "My signal is weak in this room.", "この部屋は電波が弱い。", "week(週)と同じ発音。"),
    ("tired", "/ˈtaɪərd/", "形", "疲れた", "飽きた", 1, "I am tired after the long shift.", "長いシフトの後で疲れている。", "be tired of 〜(〜にうんざりしている)。"),
    ("sure", "/ʃʊr/", "形", "確信している", "確かに", 1, "Are you sure about the time?", "時間は間違いないですか？", "make sure(必ず〜する・確かめる)。"),
    ("area", "/ˈeriə/", "名", "地域", "エリア・面積", 1, "Smoking is not allowed in this area.", "このエリアは禁煙です。", "waiting area(待合場所) / parking area。"),
    ("city", "/ˈsɪti/", "名", "都市", "市・市街", 1, "Osaka is a lively city.", "大阪は活気のある都市だ。", "city hall(市役所) / city center(中心街)。"),
    ("building", "/ˈbɪldɪŋ/", "名", "建物", "ビル", 1, "The office is in the tall building.", "オフィスはその高いビルの中にある。", "build(建てる)の名詞形。"),
    ("weather", "/ˈweðər/", "名", "天気", "天候", 1, "The flight depends on the weather.", "フライトは天候次第です。", "whether(〜かどうか)と同音なので注意。"),
    ("chance", "/tʃæns/", "名", "機会", "チャンス・可能性", 1, "This is a great chance to learn.", "これは学ぶための絶好の機会だ。", "by chance(偶然に)。"),
    ("experience", "/ɪkˈspɪriəns/", "名", "経験", "体験する", 1, "She has five years of work experience.", "彼女には5年間の実務経験がある。", "不可算で「経験」、可算で「1つの体験」。"),
]

EXTRA_LV2 = [
    ("appointment", "/əˈpɔɪntmənt/", "名", "予約", "面会の約束", 2, "I have a dental appointment at four.", "4時に歯医者の予約がある。", "病院・面談など人との約束は appointment。"),
    ("reservation", "/ˌrezərˈveɪʃən/", "名", "予約", "予約席", 2, "I would like to make a reservation.", "予約をしたいのですが。", "レストラン・ホテル・切符の予約は reservation。"),
    ("invitation", "/ˌɪnvɪˈteɪʃən/", "名", "招待", "招待状", 2, "Thank you for the invitation.", "ご招待ありがとうございます。", "invite(招待する)の名詞形。"),
    ("direction", "/dəˈrekʃən/", "名", "方向", "道案内・指示", 2, "Could you give me directions to the bank?", "銀行への道を教えていただけますか？", "複数形 directions で「道順・行き方」。"),
    ("location", "/loʊˈkeɪʃən/", "名", "場所", "立地・位置", 2, "The hotel is in a great location.", "そのホテルは立地がとても良い。", "be located in 〜(〜に位置している)。"),
    ("address", "/ˈædres/", "名", "住所", "演説・対処する", 2, "Please write your home address here.", "ここに自宅の住所を書いてください。", "動詞では「(問題に)対処する」でTOEIC頻出。"),
    ("signature", "/ˈsɪɡnətʃər/", "名", "署名", "サイン", 2, "We need your signature on this form.", "この用紙に署名が必要です。", "sign(署名する)の名詞形。"),
    ("form", "/fɔːrm/", "名", "用紙", "書式・形", 2, "Fill out the registration form.", "登録用紙に記入してください。", "application form(申込書) / order form(注文書)。"),
    ("list", "/lɪst/", "名", "一覧", "リスト・記載する", 2, "Check your name on the guest list.", "招待客リストで名前を確認してください。", "waiting list(キャンセル待ちリスト)。"),
    ("detail", "/ˈdiːteɪl/", "名", "詳細", "細部", 2, "Visit our website for more details.", "詳細はウェブサイトをご覧ください。", "in detail(詳しく)は超頻出。"),
    ("information", "/ˌɪnfərˈmeɪʃən/", "名", "情報", "案内", 2, "Ask at the information desk.", "案内所で尋ねてください。", "不可算名詞！informations と s を付けない。"),
    ("advice", "/ədˈvaɪs/", "名", "助言", "アドバイス", 2, "Thank you for your helpful advice.", "役に立つアドバイスをありがとう。", "不可算名詞。動詞は advise(/ədˈvaɪz/)。"),
    ("opinion", "/əˈpɪnjən/", "名", "意見", "見解", 2, "What is your opinion on this plan?", "この計画についてあなたの意見は？", "in my opinion(私の意見では)。"),
    ("choice", "/tʃɔɪs/", "名", "選択", "選択肢", 2, "You have two choices for lunch.", "昼食には2つの選択肢がある。", "choose(選ぶ)の名詞形。"),
    ("option", "/ˈɑːpʃən/", "名", "選択肢", "オプション", 2, "Delivery is the fastest option.", "配達が一番速い選択肢です。", "optional(任意の)の名詞形。"),
    ("issue", "/ˈɪʃuː/", "名", "問題", "課題・発行号", 2, "We fixed the login issue today.", "今日ログインの問題を修正した。", "雑誌の「号(May issue)」や動詞「発行する」も出る。"),
    ("solution", "/səˈluːʃən/", "名", "解決策", "解答", 2, "We found a simple solution.", "簡単な解決策を見つけた。", "solve(解決する)の名詞形。"),
    ("goal", "/ɡoʊl/", "名", "目標", "ゴール", 2, "My goal is to score 600 on TOEIC.", "私の目標はTOEICで600点を取ることだ。", "achieve a goal(目標を達成する)。"),
    ("effort", "/ˈefərt/", "名", "努力", "取り組み", 2, "Thank you for all your hard effort.", "一生懸命な努力に感謝します。", "make an effort(努力する)。"),
    ("skill", "/skɪl/", "名", "技能", "スキル・腕前", 2, "Good communication skills are important.", "良いコミュニケーション能力は重要だ。", "improve one's skills(スキルを伸ばす)。"),
    ("course", "/kɔːrs/", "名", "講座", "コース・進路", 2, "I signed up for an online course.", "オンライン講座に申し込んだ。", "of course(もちろん)。"),
    ("class", "/klæs/", "名", "授業", "クラス・等級", 2, "The yoga class starts at six.", "ヨガのクラスは6時に始まる。", "business class / economy class。"),
    ("lecture", "/ˈlektʃər/", "名", "講義", "講演", 2, "Over 100 students attended the lecture.", "100人以上の学生が講義に出席した。", "give a lecture(講義・講演をする)。"),
    ("tour", "/tʊr/", "名", "見学", "ツアー・観光", 2, "We joined a guided tour of the factory.", "工場のガイド付き見学に参加した。", "guided tour(案内付きツアー)。"),
    ("trip", "/trɪp/", "名", "旅行", "出張", 2, "He is away on a business trip.", "彼は出張で不在です。", "business trip(出張)はTOEIC最頻出。"),
    ("luggage", "/ˈlʌɡɪdʒ/", "名", "手荷物", "スーツケース類", 2, "Do not leave your luggage unattended.", "手荷物から目を離さないでください。", "不可算名詞。baggage とほぼ同じ。"),
    ("passenger", "/ˈpæsɪndʒər/", "名", "乗客", "旅客", 2, "All passengers must show their tickets.", "乗客全員が切符を提示する必要がある。", "電車・バス・飛行機・タクシーの乗客。"),
    ("fare", "/fer/", "名", "運賃", "料金", 2, "The train fare went up this year.", "今年電車の運賃が上がった。", "交通機関の料金は fare。"),
    ("route", "/ruːt/", "名", "経路", "ルート・路線", 2, "This is the shortest route to the park.", "これが公園への最短ルートです。", "bus route(バス路線)。"),
    ("bridge", "/brɪdʒ/", "名", "橋", "架け橋", 2, "The bridge is closed for repairs.", "その橋は修理のため通行止めだ。", "cross the bridge(橋を渡る)。"),
    ("invite", "/ɪnˈvaɪt/", "動", "招待する", "誘う", 2, "We invited all clients to the opening.", "開店イベントに全取引先を招待した。", "invite 人 to 場所/イベント。"),
    ("suggest", "/səɡˈdʒest/", "動", "提案する", "勧める", 2, "I suggest taking the early train.", "早い電車に乗ることを提案します。", "suggest の後ろは 〜ing。"),  # dedup handled below
    ("advise", "/ədˈvaɪz/", "動", "助言する", "忠告する", 2, "I advise you to book early.", "早めに予約することをお勧めします。", "advise 人 to do。名詞は advice。"),
    ("promise", "/ˈprɑːmɪs/", "動", "約束する", "見込み・約束", 2, "We promise fast and safe delivery.", "迅速で安全な配達をお約束します。", "keep a promise(約束を守る)。"),
    ("offer", "/ˈɔːfər/", "動", "提供する", "申し出る", 2, "They offered him a full-time job.", "彼らは彼にフルタイムの仕事を提示した。", "dedup"),  # dedup handled below
    ("support", "/səˈpɔːrt/", "動", "支援する", "支える・サポート", 2, "Thank you for supporting our shop.", "当店をご支援いただきありがとうございます。", "customer support(顧客サポート)。"),
    ("protect", "/prəˈtekt/", "動", "守る", "保護する", 2, "Wear gloves to protect your hands.", "手を守るために手袋を着けてください。", "protect A from B(AをBから守る)。"),
    ("prevent", "/prɪˈvent/", "動", "防ぐ", "妨げる", 2, "This rule helps prevent accidents.", "この規則は事故を防ぐのに役立つ。", "prevent A from 〜ing(Aが〜するのを防ぐ)。"),
    ("avoid", "/əˈvɔɪd/", "動", "避ける", "回避する", 2, "Leave early to avoid heavy traffic.", "ひどい渋滞を避けるため早めに出よう。", "後ろに動詞を置くときは 〜ing。"),
    ("solve", "/sɑːlv/", "動", "解決する", "解く", 2, "We solved the issue within an hour.", "1時間以内にその問題を解決した。", "solve a problem(問題を解決する)。"),
    ("create", "/kriˈeɪt/", "動", "作る", "生み出す・作成する", 2, "Please create an account first.", "まずアカウントを作成してください。", "creation(創造) / creative(創造的な)。"),
    ("design", "/dɪˈzaɪn/", "動", "設計する", "デザインする", 2, "She designed the company logo.", "彼女が会社のロゴをデザインした。", "名詞・動詞どちらも頻出。"),
    ("produce", "/prəˈduːs/", "動", "生産する", "製造する・生み出す", 2, "This factory produces car parts.", "この工場は自動車部品を生産している。", "名詞の produce(/ˈprɑːduːs/)は「農産物」。"),
    ("develop", "/dɪˈveləp/", "動", "開発する", "発展する", 2, "They developed a new battery.", "彼らは新しいバッテリーを開発した。", "development(開発・発展)。"),
    ("collect", "/kəˈlekt/", "動", "集める", "回収する・収集する", 2, "We collect feedback from every user.", "すべての利用者から意見を集めている。", "collection(コレクション・回収)。"),
    ("select", "/sɪˈlekt/", "動", "選ぶ", "選択する", 2, "Select your language on the screen.", "画面で言語を選んでください。", "choose の少しフォーマル版。selection(品揃え・選択)。"),
    ("compare", "/kəmˈper/", "動", "比べる", "比較する", 2, "Compare the two plans carefully.", "2つのプランを注意深く比べてください。", "compare A with B(AとBを比較する)。"),
    ("check out", "/tʃek aʊt/", "動", "チェックアウトする", "確認する・精算する", 2, "Guests must check out by eleven.", "宿泊客は11時までにチェックアウトする必要がある。", "ホテルの退室や図書館の貸出に使う。"),
    ("enter", "/ˈentər/", "動", "入る", "入力する・参加する", 2, "Enter your password to log in.", "ログインするためパスワードを入力してください。", "前置詞 into は不要。enter + 部屋/データ。"),
    ("reach", "/riːtʃ/", "動", "着く", "連絡がつく・届く", 2, "You can reach me by phone anytime.", "いつでも電話で連絡がつきます。", "arrive at と違い前置詞不要。reach + 場所/人。"),
    ("polite", "/pəˈlaɪt/", "形", "丁寧な", "礼儀正しい", 2, "The staff were polite and helpful.", "スタッフは丁寧で親切だった。", "反対語は impolite / rude。"),
    ("helpful", "/ˈhelpfəl/", "形", "役に立つ", "親切な", 2, "Your advice was very helpful.", "あなたの助言はとても役に立った。", "人に対して使うと「親切で助かる」。"),
    ("familiar", "/fəˈmɪliər/", "形", "詳しい", "見覚えがある・親しみやすい", 2, "Are you familiar with this software?", "このソフトに詳しいですか？", "be familiar with 〜(〜をよく知っている)。"),
]

EXTRA_LV3 = [
    ("revenue", "/ˈrevənuː/", "名", "収益", "売上高", 3, "Annual revenue rose by twelve percent.", "年間収益は12%上昇した。", "profit(利益)に対し、revenue はコストを引く前の総売上。"),
    ("quarter", "/ˈkwɔːrtər/", "名", "四半期", "4分の1・15分", 3, "Sales grew in the third quarter.", "第3四半期に売上が伸びた。", "quarterly(四半期ごとの)もTOEIC頻出。"),
    ("strategy", "/ˈstrætədʒi/", "名", "戦略", "計画", 3, "We need a new marketing strategy.", "新しいマーケティング戦略が必要だ。", "strategic(戦略的な)。"),
    ("proposal", "/prəˈpoʊzəl/", "名", "提案", "企画書", 3, "The committee accepted our proposal.", "委員会は私たちの提案を受け入れた。", "propose(提案する)の名詞形。"),
    ("agenda", "/əˈdʒendə/", "名", "議題", "会議の予定表", 3, "The first item on the agenda is budget.", "議題の最初の項目は予算です。", "on the agenda(議題に載っている)。"),
    ("venue", "/ˈvenjuː/", "名", "会場", "開催地", 3, "The venue can hold 500 guests.", "その会場は500人の客を収容できる。", "イベント・式典・会議の「会場」。"),
    ("seminar", "/ˈsemɪnɑːr/", "名", "セミナー", "講習会", 3, "She spoke at a business seminar.", "彼女はビジネスセミナーで登壇した。", "workshop(体験型講習)とセットで覚える。"),
    ("exhibition", "/ˌeksɪˈbɪʃən/", "名", "展示会", "展覧会", 3, "The art exhibition runs until Sunday.", "その美術展は日曜日まで開催中だ。", "exhibit(展示する・展示品)の名詞形。"),
    ("candidate", "/ˈkændɪdət/", "名", "候補者", "応募者", 3, "We interviewed five candidates today.", "今日5人の応募者を面接した。", "採用文脈で applicant(応募者)と並ぶ超頻出語。"),
    ("applicant", "/ˈæplɪkənt/", "名", "応募者", "申請者", 3, "All applicants must submit a resume.", "全応募者は履歴書を提出する必要がある。", "apply(応募する) + -ant(人)。"),
    ("representative", "/ˌreprɪˈzentətɪv/", "名", "担当者", "代表者・営業担当", 3, "Speak to a customer representative.", "カスタマー担当者にお話しください。", "sales representative(営業担当)は超頻出。"),
    ("executive", "/ɪɡˈzekjətɪv/", "名", "役員", "重役・経営幹部", 3, "Company executives met in Tokyo.", "会社の役員たちが東京で会議を開いた。", "CEO = Chief Executive Officer。"),
    ("committee", "/kəˈmɪti/", "名", "委員会", "委員たち", 3, "The committee will make the final decision.", "委員会が最終決定を下す。", "m, t, e が2つずつ続く綴りに注意。"),
    ("supplier", "/səˈplaɪər/", "名", "納入業者", "仕入れ先", 3, "We changed our paper supplier.", "紙の仕入れ先を変更した。", "supply(供給する) + -er。vendor も同義。"),
    ("warehouse", "/ˈwerhaʊs/", "名", "倉庫", "配送センター", 3, "The items are stored in our warehouse.", "商品は当社の倉庫に保管されている。", "ware(品物) + house(建物)。"),
    ("merchandise", "/ˈmɜːrtʃəndaɪs/", "名", "商品", "売り物", 3, "All merchandise is twenty percent off.", "全商品20%オフです。", "不可算名詞！s を付けない。"),
    ("manufacturer", "/ˌmænjuˈfæktʃərər/", "名", "製造業者", "メーカー", 3, "Contact the manufacturer for spare parts.", "予備部品はメーカーに連絡してください。", "manufacture(製造する)の名詞形。"),
    ("procedure", "/prəˈsiːdʒər/", "名", "手順", "手続き", 3, "Follow the standard safety procedure.", "標準の安全手順に従ってください。", "proceed(進む)に関連。"),
    ("requirement", "/rɪˈkwaɪərmənt/", "名", "必要条件", "要件", 3, "A degree is a requirement for this role.", "この職種には学位が必須条件だ。", "meet the requirements(要件を満たす)。"),
    ("guideline", "/ˈɡaɪdlaɪn/", "名", "指針", "ガイドライン", 3, "Read the safety guidelines before work.", "作業前に安全ガイドラインを読んでください。", "通常複数形 guidelines で使う。"),
    ("property", "/ˈprɑːpərti/", "名", "所有物", "不動産・特性", 3, "Lost property is kept at the front desk.", "忘れ物はフロントで保管されています。", "personal property(私物) / real property(不動産)。"),
    ("construction", "/kənˈstrʌkʃən/", "名", "建設", "工事", 3, "The road is under construction.", "その道路は工事中です。", "under construction(工事中)はTOEIC鉄板。"),
    ("maintenance", "/ˈmeɪntənəns/", "名", "保守", "点検・メンテナンス", 3, "The elevator is closed for maintenance.", "エレベーターは点検のため停止中だ。", "maintain(維持する)の名詞形。"),
    ("utility", "/juːˈtɪləti/", "名", "水道光熱", "公共料金・実用性", 3, "Rent includes all utility bills.", "家賃には水道光熱費がすべて含まれている。", "utility bills(水道光熱費)。"),
    ("insurance", "/ɪnˈʃʊrəns/", "名", "保険", "保険金", 3, "Buy travel insurance before your trip.", "旅行前に旅行保険に入りましょう。", "health insurance(健康保険)。"),
    ("negotiate", "/nɪˈɡoʊʃieɪt/", "動", "交渉する", "折り合いをつける", 3, "They negotiated a lower price.", "彼らはより低い価格を交渉した。", "negotiation(交渉)。"),
    ("accomplish", "/əˈkɑːmplɪʃ/", "動", "達成する", "やり遂げる", 3, "We accomplished our sales goal early.", "私たちは売上目標を早めに達成した。", "achieve とほぼ同じ意味。"),
    ("achieve", "/əˈtʃiːv/", "動", "達成する", "成し遂げる", 3, "She achieved a high score on the test.", "彼女はテストで高得点を達成した。", "achievement(功績・達成)。"),
    ("establish", "/ɪˈstæblɪʃ/", "動", "設立する", "確立する", 3, "The firm was established in 1998.", "その会社は1998年に設立された。", "found(設立する)と並ぶビジネス頻出語。"),
    ("distribute", "/dɪˈstrɪbjuːt/", "動", "配布する", "流通させる", 3, "Staff distributed flyers at the station.", "スタッフが駅前でチラシを配った。", "distribution(配布・流通)。"),
    ("transport", "/trænˈspɔːrt/", "動", "輸送する", "運ぶ・交通機関", 3, "Trucks transport goods to the port.", "トラックが港へ貨物を輸送する。", "public transportation(公共交通機関)。"),
    ("estimate", "/ˈestɪmeɪt/", "動", "見積もる", "推定する・見積書", 3, "We estimate the repair will take two days.", "修理には2日かかると見積もっている。", "名詞では /ˈestɪmət/(見積もり)。"),
    ("evaluate", "/ɪˈvæljueɪt/", "動", "評価する", "査定する", 3, "Managers evaluate staff twice a year.", "管理職は年2回スタッフを評価する。", "value(価値)が語源。evaluation(評価)。"),
    ("verify", "/ˈverɪfaɪ/", "動", "確認する", "照合する・立証する", 3, "Please verify your email address.", "メールアドレスを確認してください。", "confirm より「事実や本人性を照合する」ニュアンス。"),
    ("authorize", "/ˈɔːθəraɪz/", "動", "認可する", "権限を与える", 3, "Only managers can authorize refunds.", "返金を承認できるのは管理職だけです。", "authorized personnel only(関係者以外立入禁止)。"),
    ("restrict", "/rɪˈstrɪkt/", "動", "制限する", "限定する", 3, "Access is restricted to staff members.", "立ち入りはスタッフに制限されている。", "restriction(制限・規制)。"),
    ("prohibit", "/proʊˈhɪbɪt/", "動", "禁止する", "禁じる", 3, "Smoking is strictly prohibited here.", "ここは厳格に禁煙です。", "forbid / ban のフォーマル版。"),
    ("guarantee", "/ˌɡærənˈtiː/", "動", "保証する", "保証書", 3, "We guarantee next-day delivery.", "翌日配達を保証します。", "money-back guarantee(返金保証)。"),
    ("reimburse", "/ˌriːɪmˈbɜːrs/", "動", "払い戻す", "経費精算する", 3, "The company will reimburse travel costs.", "会社が旅費を精算してくれます。", "立て替えた経費を戻すときに使うTOEIC頻出語。"),
    ("subscribe", "/səbˈskraɪb/", "動", "定期購読する", "登録する", 3, "Subscribe to our newsletter for updates.", "最新情報のためニュースレターに登録してください。", "subscribe to 〜。subscription(サブスク・定期購読)。"),
    ("attach", "/əˈtætʃ/", "動", "添付する", "取り付ける", 3, "I have attached the invoice to this email.", "このメールに請求書を添付しました。", "attachment(添付ファイル)。"),
    ("enclose", "/ɪnˈkloʊz/", "動", "同封する", "囲む", 3, "Please find the receipt enclosed.", "領収書を同封しておりますのでご確認ください。", "メールは attach、封筒・郵便は enclose。"),
    ("inquire", "/ɪnˈkwaɪər/", "動", "問い合わせる", "尋ねる", 3, "I am writing to inquire about the job.", "求人の件でお問い合わせしています。", "inquiry(問い合わせ)。"),
    ("post", "/poʊst/", "動", "掲示する", "投稿する・郵送する", 3, "The schedule is posted on the wall.", "予定表は壁に掲示されている。", "掲示板やサイトに「載せる」意味で頻出。"),
    ("urgent", "/ˈɜːrdʒənt/", "形", "緊急の", "差し迫った", 3, "This is an urgent matter.", "これは緊急の用件です。", "urgently(至急)。"),
    ("valid", "/ˈvælɪd/", "形", "有効な", "妥当な", 3, "This coupon is valid until June 30.", "このクーポンは6月30日まで有効だ。", "反対語は invalid / expired(期限切れ)。"),
    ("complimentary", "/ˌkɑːmplɪˈmentəri/", "形", "無料の", "優待の", 3, "Guests receive complimentary coffee.", "宿泊客は無料コーヒーをもらえる。", "free のホテル・航空向けフォーマル表現。"),
    ("confidential", "/ˌkɑːnfɪˈdenʃəl/", "形", "機密の", "極秘の", 3, "Keep all client data confidential.", "顧客データはすべて機密扱いにしてください。", "ビジネス書類の超頻出語。"),
    ("substantial", "/səbˈstænʃəl/", "形", "かなりの", "大幅な・実質的な", 3, "We saw a substantial rise in orders.", "注文数が大幅に増加した。", "large / significant のフォーマル版。"),
    ("efficiently", "/ɪˈfɪʃəntli/", "副", "効率的に", "手際よく", 3, "The new system works more efficiently.", "新システムはより効率的に動く。", "efficient(効率的な)の副詞形。"),
]

IDIOMS_LV4 = [
    ("look forward to", "/lʊk ˈfɔːrwərd tuː/", "熟", "〜を楽しみに待つ", "心待ちにする", 4, "I look forward to seeing you.", "お会いできるのを楽しみにしています。", "後ろは名詞または 〜ing。メール結びの超鉄板。"),
    ("in charge of", "/ɪn tʃɑːrdʒ ʌv/", "熟", "〜を担当している", "責任者である", 4, "She is in charge of marketing.", "彼女はマーケティングを担当している。", "be responsible for とほぼ同じ意味。"),
    ("be responsible for", "/bi rɪˈspɑːnsəbəl fɔːr/", "熟", "〜に責任がある", "〜を担当する", 4, "He is responsible for the budget.", "彼が予算の責任者だ。", "TOEICで仕事分担を述べるときの定番。"),
    ("in advance", "/ɪn ədˈvæns/", "熟", "あらかじめ", "事前に", 4, "Please book your seat in advance.", "事前に席を予約してください。", "Thank you in advance.(あらかじめ感謝します)。"),
    ("on time", "/ɑːn taɪm/", "熟", "時間通りに", "定刻に", 4, "The train arrived on time.", "電車は時間通りに到着した。", "in time(間に合って)との違いを意識。"),
    ("in time", "/ɪn taɪm/", "熟", "間に合って", "やがて", 4, "We got to the gate just in time.", "ギリギリ搭乗口に間に合った。", "in time for 〜(〜に間に合って)。"),
    ("as soon as possible", "/æz suːn æz ˈpɑːsəbəl/", "熟", "できるだけ早く", "至急", 4, "Please reply as soon as possible.", "できるだけ早くご返信ください。", "略して ASAP とも書く。"),
    ("right away", "/raɪt əˈweɪ/", "熟", "すぐに", "直ちに", 4, "I will send the file right away.", "すぐにファイルを送ります。", "immediately と同じ意味の日常・ビジネス表現。"),
    ("at least", "/æt liːst/", "熟", "少なくとも", "最低でも", 4, "Arrive at least ten minutes early.", "少なくとも10分前には到着してください。", "反対は at most(せいぜい)。"),
    ("at most", "/æt moʊst/", "熟", "せいぜい", "多くても", 4, "The repair will take two days at most.", "修理はかかっても最大2日です。", "at least とセットで覚える。"),
    ("at the moment", "/æt ðə ˈmoʊmənt/", "熟", "今のところ", "現在", 4, "He is busy at the moment.", "彼は今ちょうど忙しいです。", "currently / right now の丁寧な表現。"),
    ("so far", "/soʊ fɑːr/", "熟", "これまでのところ", "今のところ", 4, "Everything is going well so far.", "今のところすべて順調だ。", "現在完了形と相性が抜群。"),
    ("from now on", "/frʌm naʊ ɑːn/", "熟", "これからは", "今後", 4, "We will use this system from now on.", "これからはこのシステムを使います。", "ルール変更のお知らせで頻出。"),
    ("in the meantime", "/ɪn ðə ˈmiːntaɪm/", "熟", "その間に", "一方で", 4, "Wait here; in the meantime, I will check.", "ここでお待ちください、その間に確認します。", "meanwhile とほぼ同じ意味。"),
    ("out of order", "/aʊt ʌv ˈɔːrdər/", "熟", "故障中", "調子が悪い", 4, "The copy machine is out of order.", "コピー機は故障中です。", "貼り紙やオフィス会話の超頻出熟語。"),
    ("out of stock", "/aʊt ʌv stɑːk/", "熟", "在庫切れで", "品切れで", 4, "Sorry, this size is out of stock.", "申し訳ありません、このサイズは在庫切れです。", "反対は in stock(在庫あり)。"),
    ("in stock", "/ɪn stɑːk/", "熟", "在庫がある", "取り揃えて", 4, "New winter coats are now in stock.", "新作の冬用コートが入荷しています。", "通販・店舗の超頻出表現。"),
    ("on sale", "/ɑːn seɪl/", "熟", "特売中で", "売り出し中で", 4, "These headphones are on sale today.", "このヘッドホンは今日特売中だ。", "for sale は「売りに出されている(非特売)」。"),
    ("free of charge", "/friː ʌv tʃɑːrdʒ/", "熟", "無料で", "タダで", 4, "Gift wrapping is free of charge.", "ギフト包装は無料です。", "for free より丁寧なビジネス表現。"),
    ("in cash", "/ɪn kæʃ/", "熟", "現金で", "キャッシュで", 4, "Can I pay in cash?", "現金で払えますか？", "カードは by credit card、現金は in cash。"),
    ("by credit card", "/baɪ ˈkredɪt kɑːrd/", "熟", "クレジットカードで", "カード払いで", 4, "We accept payment by credit card.", "クレジットカードでのお支払いが可能です。", "手段を表す by の定番。"),
    ("take place", "/teɪk pleɪs/", "熟", "行われる", "開催される", 4, "The ceremony will take place in May.", "式典は5月に行われる。", "自動詞なので受動態(be taken place)にしない！"),
    ("take part in", "/teɪk pɑːrt ɪn/", "熟", "〜に参加する", "加わる", 4, "Many students took part in the event.", "多くの学生がそのイベントに参加した。", "participate in と同じ意味。"),
    ("take care of", "/teɪk ker ʌv/", "熟", "〜を処理する", "世話をする・対応する", 4, "I will take care of the travel booking.", "出張の手配は私がやっておきます。", "ビジネスでは「対応・処理する」が超頻出。"),
    ("take advantage of", "/teɪk ədˈvæntɪdʒ ʌv/", "熟", "〜を利用する", "活用する", 4, "Take advantage of our spring sale.", "春のセールをぜひご活用ください。", "良い機会・割引を「うまく活用する」。"),
    ("make sure", "/meɪk ʃʊr/", "熟", "必ず〜する", "確かめる", 4, "Make sure to turn off the lights.", "必ず電気を消してください。", "make sure (that) 〜 / make sure to do。"),
    ("make a decision", "/meɪk ə dɪˈsɪʒən/", "熟", "決定する", "決断を下す", 4, "We need to make a decision by Friday.", "金曜日までに決定する必要がある。", "decide の名詞を使った定番表現。"),
    ("make sense", "/meɪk sens/", "熟", "理にかなう", "意味が通る", 4, "Your explanation makes sense.", "あなたの説明は納得できる。", "That makes sense.(なるほど、納得した)。"),
    ("make progress", "/meɪk ˈprɑːɡres/", "熟", "進歩する", "前進する", 4, "You are making great progress.", "すごく上達していますよ。", "progress は不可算なので a は付けない。"),
    ("find out", "/faɪnd aʊt/", "熟", "突き止める", "〜だとわかる・調べる", 4, "I will find out when the train leaves.", "電車が何時に出るか調べておきます。", "調べて「事実が判明する」ニュアンス。"),
    ("figure out", "/ˈfɪɡjər aʊt/", "熟", "理解する", "解決策を見つける", 4, "We need to figure out the cause.", "原因を突き止める必要がある。", "考えて「なるほどと解く・わかる」。"),
    ("work out", "/wɜːrk aʊt/", "熟", "うまくいく", "運動する・解決する", 4, "I hope the plan works out well.", "計画がうまくいくことを願っている。", "「うまくいく」と「筋トレする」の2大意味。"),
    ("turn out", "/tɜːrn aʊt/", "熟", "〜だとわかる", "結果になる", 4, "The event turned out to be a success.", "そのイベントは成功に終わった。", "turn out to be 〜(結果的に〜だと判明する)。"),
    ("carry out", "/ˈkæri aʊt/", "熟", "実行する", "遂行する", 4, "They carried out a customer survey.", "彼らは顧客調査を実施した。", "計画・調査・工事を「実行する」TOEIC頻出。"),
    ("set up", "/set ʌp/", "熟", "準備する", "設立する・設置する", 4, "Let us set up a meeting for Monday.", "月曜日に会議を設定しましょう。", "会議・機器・会社すべての立ち上げに使う。"),
    ("sign up", "/saɪn ʌp/", "熟", "申し込む", "登録する", 4, "Sign up for our free trial today.", "今日無料トライアルに申し込もう。", "sign up for 〜(〜に申し込む・登録する)。"),
    ("hand in", "/hænd ɪn/", "熟", "提出する", "手渡す", 4, "Please hand in your report today.", "今日レポートを提出してください。", "submit の日常版。"),
    ("hand out", "/hænd aʊt/", "熟", "配布する", "配る", 4, "She handed out copies of the agenda.", "彼女は議題のコピーを配った。", "handout(配布資料)の名詞形も頻出。"),
    ("give up", "/ɡɪv ʌp/", "熟", "あきらめる", "やめる", 4, "Do not give up studying English.", "英語の勉強をあきらめないで。", "後ろに動詞を置くときは 〜ing。"),
    ("put off", "/pʊt ɔːf/", "熟", "延期する", "先延ばしにする", 4, "We had to put off the outdoor trip.", "屋外旅行を延期せざるを得なかった。", "postpone と完全に同じ意味。"),
    ("call off", "/kɔːl ɔːf/", "熟", "中止する", "取り消す", 4, "They called off the match due to rain.", "雨のため試合を中止した。", "cancel とほぼ同じ意味。"),
    ("run out of", "/rʌn aʊt ʌv/", "熟", "〜を使い果たす", "〜が切れる", 4, "The printer ran out of ink.", "プリンターのインクが切れた。", "時間・在庫・紙・インクすべてに使う超頻出熟語。"),
    ("drop by", "/drɑːp baɪ/", "熟", "ちょっと立ち寄る", "顔を出す", 4, "Feel free to drop by my office.", "気軽に私のオフィスに立ち寄ってください。", "stop by とほぼ同じ意味。"),
    ("stop by", "/stɑːp baɪ/", "熟", "立ち寄る", "ついでに寄る", 4, "I will stop by the post office on the way.", "途中で郵便局に寄ります。", "会話・リスニングで頻出。"),
    ("show up", "/ʃoʊ ʌp/", "熟", "現れる", "姿を見せる", 4, "He did not show up for the meeting.", "彼は会議に現れなかった。", "appear / arrive の口語表現。"),
    ("go over", "/ɡoʊ ˈoʊvər/", "熟", "見直す", "一通り確認する", 4, "Let us go over the schedule together.", "一緒に予定を一通り確認しましょう。", "review とほぼ同じ。会議前の定番表現。"),
    ("go through", "/ɡoʊ θruː/", "熟", "経験する", "通り抜ける・調べる", 4, "Go through security before boarding.", "搭乗前に保安検査を通過してください。", "書類に目を通す意味でも使う。"),
    ("look into", "/lʊk ˈɪntuː/", "熟", "調査する", "調べる", 4, "I will look into the billing error.", "請求の誤りについて調べておきます。", "investigate の日常・ビジネス表現。"),
    ("look up", "/lʊk ʌp/", "熟", "調べる", "検索する", 4, "Look up the word in a dictionary.", "その単語を辞書で調べなさい。", "辞書・ネット・リストで情報を引くとき。"),
    ("look after", "/lʊk ˈæftər/", "熟", "世話をする", "面倒を見る", 4, "She looks after her neighbor's dog.", "彼女は隣人の犬の世話をしている。", "take care of と同義。"),
    ("get along with", "/ɡet əˈlɔːŋ wɪð/", "熟", "〜とうまくやる", "仲良くする", 4, "He gets along well with his coworkers.", "彼は同僚とうまくやっている。", "人間関係を表す定番表現。"),
    ("get in touch with", "/ɡet ɪn tʌtʃ wɪð/", "熟", "〜と連絡を取る", "コンタクトを取る", 4, "Please get in touch with our office.", "弊社オフィスまでご連絡ください。", "contact と同じ意味。keep in touch(連絡を取り合う)。"),
    ("get used to", "/ɡet juːst tuː/", "熟", "〜に慣れる", "馴染む", 4, "You will soon get used to the new job.", "すぐ新しい仕事に慣れますよ。", "後ろは名詞または 〜ing。"),
    ("get rid of", "/ɡet rɪd ʌv/", "熟", "〜を取り除く", "処分する", 4, "We got rid of the old desks.", "古い机を処分した。", "不要なものを「なくす・捨てる」。"),
    ("be able to", "/bi ˈeɪbəl tuː/", "熟", "〜できる", "〜することが可能", 4, "Will you be able to join us?", "参加できそうですか？", "will can と言えないので will be able to を使う。"),
    ("be about to", "/bi əˈbaʊt tuː/", "熟", "ちょうど〜しようとしている", "まさに〜するところ", 4, "The train is about to leave.", "電車がちょうど出発するところだ。", "直前の動作を表す超頻出表現。"),
    ("be willing to", "/bi ˈwɪlɪŋ tuː/", "熟", "快く〜する", "〜する気がある", 4, "We are willing to help you anytime.", "いつでも喜んでお手伝いします。", "前向きな協力を示すビジネス定番。"),
    ("be interested in", "/bi ˈɪntrəstɪd ɪn/", "熟", "〜に興味がある", "関心がある", 4, "Are you interested in this position?", "この職種に興味がありますか？", "主語は「人」。モノが主語なら interesting。"),
    ("be satisfied with", "/bi ˈsætɪsfaɪd wɪð/", "熟", "〜に満足している", "納得している", 4, "Customers are satisfied with the quality.", "顧客は品質に満足している。", "satisfaction(満足)とセットで覚える。"),
    ("be familiar with", "/bi fəˈmɪliər wɪð/", "熟", "〜をよく知っている", "〜に詳しい", 4, "She is familiar with local laws.", "彼女は地域の法律に詳しい。", "TOEIC採用・業務文脈の鉄板。"),
    ("be eligible for", "/bi ˈelɪdʒəbəl fɔːr/", "熟", "〜の資格がある", "〜の対象である", 4, "Full-time staff are eligible for bonuses.", "正社員はボーナスの対象です。", "割引・特典・応募資格で頻出。"),
    ("be supposed to", "/bi səˈpoʊzd tuː/", "熟", "〜することになっている", "〜するはずだ", 4, "The package is supposed to arrive today.", "荷物は今日届く予定になっている。", "予定・ルール・期待を表す万能表現。"),
    ("be likely to", "/bi ˈlaɪkli tuː/", "熟", "〜しそうだ", "〜する可能性が高い", 4, "Prices are likely to rise next month.", "来月は価格が上がりそうだ。", "反対は be unlikely to(〜しそうにない)。"),
    ("depend on", "/dɪˈpend ɑːn/", "熟", "〜次第である", "〜に頼る", 4, "The price depends on the season.", "価格は季節によって変わります。", "It depends.(場合によるよ)は日常会話でも超頻出。"),
    ("rely on", "/rɪˈlaɪ ɑːn/", "熟", "〜を頼りにする", "信頼する", 4, "Many commuters rely on this train line.", "多くの通勤者がこの路線を頼りにしている。", "reliable(信頼できる)の元の表現。"),
    ("focus on", "/ˈfoʊkəs ɑːn/", "熟", "〜に集中する", "焦点を当てる", 4, "Let us focus on the main task first.", "まず主要な作業に集中しよう。", "concentrate on と同義。"),
    ("deal with", "/diːl wɪð/", "熟", "〜に対処する", "〜を取り扱う", 4, "She deals with customer inquiries.", "彼女は顧客からの問い合わせに対応している。", "問題や業務を「処理・対応する」超頻出語。"),
    ("belong to", "/bɪˈlɔːŋ tuː/", "熟", "〜に所属する", "〜の所有物である", 4, "Does this umbrella belong to you?", "この傘はあなたのものですか？", "進行形にしない動詞。"),
    ("consist of", "/kənˈsɪst ʌv/", "熟", "〜から成る", "〜で構成される", 4, "The course consists of ten lessons.", "その講座は10回のレッスンで構成されている。", "受動態にしない(be consisted of は誤り)。"),
    ("refer to", "/rɪˈfɜːr tuː/", "熟", "〜を参照する", "〜に言及する", 4, "Please refer to page five for details.", "詳細は5ページを参照してください。", "マニュアル・案内メールの定番。"),
    ("apologize for", "/əˈpɑːlədʒaɪz fɔːr/", "熟", "〜を謝罪する", "〜をお詫びする", 4, "We apologize for the inconvenience.", "ご不便をおかけしてお詫び申し上げます。", "後ろに謝罪の理由(名詞/〜ing)を置く。"),
    ("apply for", "/əˈplaɪ fɔːr/", "熟", "〜に応募する", "〜を申請する", 4, "I want to apply for a library card.", "図書館カードを作りたい(申請したい)。", "仕事・ビザ・カードなどの申請に使う。"),
    ("due to", "/duː tuː/", "熟", "〜のため", "〜が原因で", 4, "The train stopped due to heavy snow.", "大雪のため電車が止まった。", "because of のビジネス版。後ろは名詞。"),
    ("because of", "/bɪˈkɔːz ʌv/", "熟", "〜のために", "〜のせいで", 4, "We stayed indoors because of the rain.", "雨のため室内にいた。", "because は後ろに文、because of は後ろに名詞。"),
    ("thanks to", "/θæŋks tuː/", "熟", "〜のおかげで", "〜により", 4, "Thanks to your help, we finished early.", "あなたの助けのおかげで早く終わった。", "プラスの原因を述べるときの定番。"),
    ("instead of", "/ɪnˈsted ʌv/", "熟", "〜の代わりに", "〜ではなく", 4, "Take the stairs instead of the elevator.", "エレベーターの代わりに階段を使おう。", "後ろは名詞または 〜ing。"),
    ("in addition to", "/ɪn əˈdɪʃən tuː/", "熟", "〜に加えて", "〜のほかに", 4, "In addition to tea, we serve coffee.", "お茶に加えてコーヒーも提供しています。", "besides と同じ意味のフォーマル表現。"),
    ("as well as", "/æz wel æz/", "熟", "〜だけでなく", "〜と同様に", 4, "We sell books as well as stationery.", "文房具だけでなく本も売っています。", "B as well as A で「AだけでなくBも」。"),
    ("such as", "/sʌtʃ æz/", "熟", "〜のような", "たとえば〜", 4, "We offer fruits such as apples and pears.", "リンゴや梨などの果物を提供している。", "具体例を挙げるときの超基本表現。"),
    ("in order to", "/ɪn ˈɔːrdər tuː/", "熟", "〜するために", "〜する目的で", 4, "Speak clearly in order to be heard.", "聞こえるようにはっきり話してください。", "後ろは動詞の原形。"),
    ("as a result", "/æz ə rɪˈzʌlt/", "熟", "その結果", "結果として", 4, "Sales rose; as a result, we hired more staff.", "売上が伸び、その結果スタッフを増員した。", "as a result of 〜 で「〜の結果として」。"),
    ("for example", "/fɔːr ɪɡˈzæmpəl/", "熟", "たとえば", "一例として", 4, "For example, you can study on the train.", "たとえば、電車の中で勉強できる。", "for instance と同じ。"),
    ("in fact", "/ɪn fækt/", "熟", "実際は", "実のところ", 4, "It looks hard; in fact, it is quite easy.", "難しそうに見えるが、実際はかなり簡単だ。", "前の内容を強調・訂正するときに使う。"),
    ("in general", "/ɪn ˈdʒenərəl/", "熟", "一般的に", "概して", 4, "In general, morning flights are cheaper.", "一般的に朝の便のほうが安い。", "generally speaking と同義。"),
    ("in detail", "/ɪn ˈdiːteɪl/", "熟", "詳しく", "詳細に", 4, "We will discuss the plan in detail later.", "計画については後ほど詳しく話し合います。", "detail は単数形のまま使う。"),
    ("in person", "/ɪn ˈpɜːrsən/", "熟", "直接会って", "対面で", 4, "Please submit the form in person.", "用紙は直接窓口で提出してください。", "オンライン・郵送ではなく「本人が直接」。"),
    ("on behalf of", "/ɑːn bɪˈhælf ʌv/", "熟", "〜を代表して", "〜の代理で", 4, "On behalf of the team, thank you.", "チームを代表してお礼申し上げます。", "スピーチや公式メールの定番表現。"),
    ("on the way", "/ɑːn ðə weɪ/", "熟", "途中で", "向かう途中に", 4, "I met Ken on the way to work.", "出勤途中でケンに会った。", "on one's way to 場所。"),
    ("by the way", "/baɪ ðə weɪ/", "熟", "ところで", "ちなみに", 4, "By the way, did you see the notice?", "ところで、あのお知らせを見た？", "話題を切り替える定番表現。"),
    ("on purpose", "/ɑːn ˈpɜːrpəs/", "熟", "わざと", "故意に", 4, "He did not break it on purpose.", "彼はわざと壊したわけではない。", "反対は by mistake / by accident(うっかり)。"),
    ("by mistake", "/baɪ mɪˈsteɪk/", "熟", "間違えて", "うっかり", 4, "I sent the email twice by mistake.", "間違えてメールを2回送ってしまった。", "by accident とほぼ同じ。"),
    ("all of a sudden", "/ɔːl ʌv ə ˈsʌdən/", "熟", "突然", "急に", 4, "All of a sudden, the power went out.", "突然、停電になった。", "suddenly と同じ意味。"),
    ("a variety of", "/ə vəˈraɪəti ʌv/", "熟", "さまざまな", "いろいろな", 4, "The cafe offers a variety of teas.", "そのカフェはさまざまなお茶を提供している。", "various とほぼ同じ。TOEIC広告の超頻出。"),
    ("a number of", "/ə ˈnʌmbər ʌv/", "熟", "たくさんの", "いくつかの", 4, "A number of guests arrived early.", "多くの客が早めに到着した。", "many に近い。the number of 〜 は「〜の数」。"),
    ("plenty of", "/ˈplenti ʌv/", "熟", "たくさんの", "十分な", 4, "We have plenty of time before the train.", "電車まで十分時間がある。", "可算・不可算どちらの名詞にも使える。"),
    ("up to", "/ʌp tuː/", "熟", "最大〜まで", "〜次第で", 4, "Save up to fifty percent this weekend.", "今週末は最大50%オフ。", "「最大〜まで」と「It is up to you(あなた次第)」。"),
    ("prior to", "/ˈpraɪər tuː/", "熟", "〜より前に", "〜に先立って", 4, "Check the rules prior to entry.", "入場前にルールを確認してください。", "before のビジネスフォーマル版。TOEIC頻出。"),
    ("as long as", "/æz lɔːŋ æz/", "熟", "〜する限り", "〜しさえすれば", 4, "You can stay as long as you like.", "好きなだけいていいですよ。", "条件を表す重要接続句。"),
    ("even though", "/ˈiːvən ðoʊ/", "熟", "〜にもかかわらず", "〜だけれども", 4, "He walked to work even though it rained.", "雨が降っていたのに彼は歩いて出勤した。", "although と同じ。後ろに文が続く。"),
    ("no longer", "/noʊ ˈlɔːŋɡər/", "熟", "もはや〜ない", "もう〜ない", 4, "This coupon is no longer valid.", "このクーポンはもう有効ではない。", "ルールやサービスの終了案内で頻出。"),
]


def main():
    words_path = Path(__file__).resolve().parent.parent / "data" / "words.json"
    existing = json.loads(words_path.read_text(encoding="utf-8"))
    # Keep original w001-w300 intact
    base = [w for w in existing if int(w["id"][1:]) <= 300]
    assert len(base) == 300, f"Expected 300 base words, got {len(base)}"

    seen = {w["word"].lower() for w in base}

    def collect(rows, target_count):
        out = []
        for row in rows:
            key = row[0].lower()
            if key in seen:
                continue
            seen.add(key)
            out.append(row)
            if len(out) == target_count:
                break
        assert len(out) == target_count, f"Expected {target_count}, got {len(out)}"
        return out

    lv1_add = collect(EXTRA_LV1, 50)
    lv2_add = collect(EXTRA_LV2, 50)
    lv3_add = collect(EXTRA_LV3, 50)
    lv4_add = collect(IDIOMS_LV4, 100)

    all_new = lv1_add + lv2_add + lv3_add + lv4_add
    next_idx = 301
    for row in all_new:
        word, phonetic, pos, meaning, sub_meanings, level, example, example_ja, hint = row
        base.append({
            "id": f"w{next_idx:03d}",
            "word": word,
            "phonetic": phonetic,
            "pos": pos,
            "meaning": meaning,
            "subMeanings": sub_meanings,
            "level": level,
            "example": example,
            "exampleJa": example_ja,
            "hint": hint,
            "custom": False,
        })
        next_idx += 1

    words_path.write_text(json.dumps(base, ensure_ascii=False, indent=2), encoding="utf-8")

    counts = {1: 0, 2: 0, 3: 0, 4: 0}
    for w in base:
        counts[w["level"]] += 1
    print(f"Total words written: {len(base)}")
    print(f"Level counts: {counts}")


if __name__ == "__main__":
    main()
