import JSZip from 'jszip';
import { EbookFormatSpec, NovelChapter, NovelDocument, TypographyOptions } from '../types/ebook';

// Common Simplified <-> Traditional character mapping for novel typography
const S2T_PAIRS =
  '万萬与與专專业業东東丝絲丢丟两兩严嚴丧喪个個丰豐临臨为為丽麗举舉义義乐樂习習乡鄉书書买買乱亂争爭' +
  '于於亏虧云雲亚亞产產亩畝亲親亿億仅僅从從仑侖仓倉们們价價众眾优優伙夥会會伟偉传傳伤傷伦倫伪偽体體' +
  '余餘佣傭侠俠侣侶侦偵侧側侨僑俩倆俭儉倾傾偿償儿兒兑兌兰蘭关關兴興养養兽獸内內冈岡册冊军軍农農冯馮' +
  '冲衝决決况況冻凍净淨凄淒凉涼减減凑湊凛凜几幾凤鳳凭憑凯凱击擊凿鑿划劃刘劉则則刚剛创創删刪别別刭剄' +
  '制製刹剎剑劍剂劑剧劇劝勸办辦务務动動励勵劲勁劳勞势勢勋勳匀勻区區医醫华華协協单單卖賣卢盧卫衛却卻' +
  '厂廠厅廳历歷厉厲压壓厌厭厕廁厢廂厦廈厨廚厩廄县縣参參双雙发發变變叙敘叠疊只隻台臺叶葉号號叹嘆吁籲' +
  '后後吓嚇吕呂吗嗎吨噸听聽启啟吴吳呐吶员員呜嗚咏詠咨諮响響哑啞哗嘩哟喲唤喚啸嘯嘱囑团團园園围圍国國' +
  '图圖圆圓圣聖场場坏壞块塊坚堅坛壇坝壩坞塢坟墳坠墜垄壟垒壘垦墾垫墊堕墮涂塗壮壯声聲处處备備复復够夠' +
  '头頭夸誇夹夾夺奪奁奩奋奮奖獎奥奧妆妝妇婦妈媽妩嫵妪嫗娄婁娇嬌娱娛婶嬸孙孫学學孪孿宁寧宝寶实實宠寵' +
  '审審宫宮宪憲宽寬宾賓寝寢对對寻尋导導寿壽将將尔爾尘塵尝嘗尧堯尸屍尽盡层層届屆属屬岁歲岂豈岗崗岘峴' +
  '岚嵐岛島岩巖岭嶺峡峽峦巒崭嶄巩鞏币幣帅帥师師帐帳帘簾带帶帧幀帮幫干幹并並广廣庄莊庆慶庐廬库庫应應' +
  '庙廟庞龐废廢开開异異弃棄张張弥彌弯彎弹彈强強归歸当當录錄彦彥彻徹径徑忆憶忏懺忧憂怀懷态態怂慫怃憮' +
  '怅悵怜憐总總恋戀恒恆耻恥恳懇恶惡恼惱恽惲悦悅悬懸悯憫惊驚惧懼惨慘惩懲惫憊惭慚惯慣愤憤愿願慑懾懒懶' +
  '戏戲战戰户戶执執扩擴扫掃扬揚扰擾抚撫抛拋抢搶护護报報担擔拟擬拢攏拣揀拥擁拦攔拧擰拨撥择擇挂掛挚摯' +
  '挛攣损損捡撿换換捣搗据據掳擄掷擲掸撣掺摻搁擱揽攬摆擺摇搖摊攤撑撐撵攆撷擷撸擼攒攢敌敵敛斂数數斋齋' +
  '斗鬥斩斬断斷无無旧舊时時旷曠显顯晋晉晒曬晓曉晕暈暂暫暧曖术術朴樸机機杀殺杂雜权權杆桿条條来來杨楊' +
  '极極构構枪槍枫楓枭梟柜櫃柠檸杰傑标標栈棧栋棟栏欄树樹栖棲样樣档檔桥橋桦樺桨槳桩樁梦夢检檢棂欞樱櫻' +
  '欢歡欧歐歼殲残殘陨隕殓殮殡殯殴毆毁毀毕畢毙斃毡氈气氣汇匯汉漢汤湯汹洶沟溝没沒沦淪沧滄沪滬泄洩泪淚' +
  '泻瀉泼潑泽澤洁潔洒灑浅淺浆漿浇澆浊濁测測济濟浏瀏浑渾浓濃涌湧涛濤涝澇涞淶涟漣涡渦涣渙涤滌润潤涧澗' +
  '涨漲涩澀淀澱渊淵渍漬渎瀆渐漸渔漁渗滲温溫湾灣湿濕溃潰溅濺满滿滤濾滥濫滦灤滨濱滩灘滚滾潜潛澜瀾濒瀕' +
  '灭滅灯燈灵靈灾災灿燦炉爐炖燉炜煒炝熗点點炼煉炽熾烁爍烂爛烃烴烛燭烟煙烦煩烧燒烨燁烩燴烫燙烬燼热熱' +
  '焕煥焖燜焘燾熏燻爱愛爷爺牍牘牵牽牺犧犊犢状狀犹猶狞獰独獨狭狹狮獅狰猙狱獄猎獵猪豬猫貓献獻玛瑪环環' +
  '现現珐琺珑瓏琐瑣琼瓊瑶瑤瑷璦瓒瓚电電画畫畅暢畴疇疗療疟瘧疠癘疡瘍疮瘡疯瘋痈癰痉痙痒癢痴癡痹痺瘅癉' +
  '瘾癮癞癩癣癬癫癲皑皚皱皺盏盞盐鹽监監盖蓋盗盜盘盤眦眥眯瞇着著睁睜睐睞睑瞼瞒瞞瞩矚矫矯矾礬矿礦码碼' +
  '砖磚砗硨砚硯砜碸砾礫础礎硇礇确確碱鹼碍礙碛磧碡磠硕碩礼禮祢禰祯禎祷禱祸禍禀稟禄祿禅禪离離秃禿秆稈' +
  '种種积積称稱秽穢税稅稳穩穷窮窃竊窍竅窑窯窜竄窝窩窥窺窦竇竖豎竞競笃篤笋筍笔筆笕筧笺箋笼籠笾籩筑築' +
  '筛篩筝箏筹籌签簽简簡箩籮箫簫节節范範篓簍籁籟类類籼秈粜糶粝糲粤粵粪糞粮糧系係紧緊红紅纤纖约約级級' +
  '纪紀纫紉纬緯纯純纱紗纲綱纳納纵縱纶綸纷紛纸紙纹紋纺紡纽紐线線练練组組绅紳细細织織终終绊絆绍紹绎繹' +
  '经經绑綁绒絨结結绕繞绘繪给給绚絢络絡绝絕统統继繼绩績绪緒续續绵綿绷繃绸綢维維绿綠缀綴缅緬缆纜缉緝' +
  '缎緞缓緩缔締缕縷编編缘緣缚縛缝縫缠纏缩縮缭繚缴繳网網罗羅罚罰罢罷羁羈羟羥羡羨翘翹翱翺耸聳聂聶聋聾' +
  '职職联聯聪聰肃肅肠腸肤膚肮骯肴餚肾腎肿腫胀脹胁脅胆膽胜勝胧朧胶膠脉脈脏臟脐臍脑腦脓膿脚腳脱脫脸臉' +
  '腊臘腌醃腻膩腾騰膑臏卧臥舆輿舍捨舰艦舱艙艰艱艳豔艺藝芜蕪芦蘆苍蒼苏蘇苹蘋茎莖茧繭荐薦荡蕩荣榮荤葷' +
  '荧熒药藥莲蓮获獲莹瑩莺鶯萝蘿萤螢营營萦縈萧蕭萨薩蒋蔣蓝藍蔷薔蔼藹蕴蘊虏虜虑慮虫蟲虽雖虾蝦蚀蝕蚁蟻' +
  '蚂螞蚕蠶蛊蠱蛮蠻蛰蟄蛱蛺蜕蛻蜡蠟蝇蠅蝉蟬蝎蠍补補衬襯袄襖袜襪袭襲装裝裤褲裢褳见見观觀规規觅覓视視' +
  '觇覘览覽觉覺觊覬觋覡觌覿觎覦觏覯觐覲觑覷觞觴触觸订訂讣訃计計讯訊讧訌讨討让讓讪訕讫訖训訓议議记記' +
  '讲講讳諱讴謳讵詎讶訝讷訥许許讹訛论論讼訟讽諷设設访訪诀訣证證诃訶评評诅詛识識诈詐诉訴诊診诋詆词詞' +
  '诏詔译譯诒詒诓誆诔誄试試诖詿诗詩诘詰诙詼诚誠诛誅诜詵话話诞誕诟詬诠詮诡詭询詢诣詣诤諍该該详詳诧詫' +
  '诨諢诩詡诫誡诬誣语語诮誚误誤诰誥诱誘诲誨诳誑说說诵誦诶誒请請诸諸诹諏诺諾读讀诼諑诽誹课課诿諉谀諛' +
  '谁誰谂諗调調谄諂谅諒谆諄谇誶谈談谊誼谋謀谌諶谍諜谎謊谏諫谐諧谑謔谒謁谓謂谔諤谕諭谖諼谗讒谙諳谚諺' +
  '谛諦谜謎谟謨谠讜谡謖谢謝谣謠谤謗谥諡谦謙谧謐谨謹谩謾谪謫谫譾谬謬谭譚谮譖谯譙谰讕谱譜谲譎谳讞谴譴' +
  '谵譫谶讖贝貝贞貞负負贡貢财財责責贤賢败敗账賬货貨质質贩販贪貪贫貧贬貶购購贮貯贯貫贰貳贱賤贲賁贳貰' +
  '贴貼贵貴贶貺贷貸贸貿费費贺賀贻貽贼賊贽贄贾賈贿賄赀貲赁賃赂賂赃贓资資赅賅赆贐赇賕赈賑赉賚赊賒赋賦' +
  '赌賭赍齎赎贖赏賞赐賜赔賠赕賧赖賴赘贅赙賻赚賺赛賽赜賾赝贗赞贊赠贈赡贍赢贏赣贛赵趙赶趕趋趨跃躍迹跡践踐' +
  '踪蹤躯軀车車轧軋轨軌轩軒转轉轭軛轮輪软軟轰轟轲軻轳轤轴軸轵軹轶軼轷軤轸軫轹轢轺軺轻輕轼軾载載轾輊' +
  '轿轎辀輈辁輇辂輅较較辄輒辅輔辆輛辇輦辈輩辉輝辊輥辋輞辍輟辎輜辏輳辐輻辑輯输輸辔轡辕轅辖轄辗輾辘轆' +
  '辙轍辚轔辞辭辟闢辩辯辫辮边邊辽遼达達迁遷过過迈邁运運还還这這进進远遠违違连連迟遲迩邇适適选選逊遜' +
  '递遞逻邏遗遺遥遙邓鄧邝鄺邬鄔邮郵邹鄒邺鄴邻鄰郁鬱郑鄭酝醞酿釀采採释釋里裡鉴鑒针針钉釘钊釗钋釙钌釕' +
  '钍釷钎釺钏釧钐釤钒釩钓釣钔鍆钕釹钗釵钙鈣钚鈈钛鈦钜鉅钝鈍钞鈔钟鐘钠鈉钡鋇钢鋼钣鈑钤鈐钥鑰钦欽钧鈞' +
  '钨鎢钩鉤钪鈧钫鈁钬鈥钭鈄钮鈕钯鈀钰鈺钱錢钲鉦钳鉗钴鈷钵缽钶鈳钷鉕钹鈸钺鉞钻鑽钼鉬钽鉭钾鉀钿鈿铀鈾' +
  '铁鐵铂鉑铃鈴铄鑠铅鉛铆鉚铈鈰铉鉉铊鉈铋鉍铌鈮铍鈹铎鐸铜銅铝鋁铟銦铠鎧铡鍘铢銖铣銑铤鋌铥銩铧鏵铨銓' +
  '铩鎩铪鉿铫銚铬鉻铭銘铮錚铯銫铰鉸铱銥铲鏟铳銃铴鐋铵銨银銀铷銣铸鑄铺鋪链鏈销銷锁鎖锂鋰锄鋤锅鍋锆鋯' +
  '锇鋨锈鏽锉銼锋鋒锌鋅锐銳锑銻锒鋃锓鋟锔鋦锕錒锖錆锗鍺锘鍩错錯锚錨锛錛锜錡锝鍀锞錁锟錕锡錫锢錮锣鑼' +
  '锤錘锥錐锦錦锨鍁锱錙键鍵锯鋸锰錳锲鍥锴鍇锵鏘锶鍶锷鍔锸鍤锹鍬锺鍾锻鍛镀鍍镁鎂镂鏤镇鎮镉鎘镊鑷镌鐫' +
  '镍鎳镏鎦镐鎬镑鎊镒鎰镓鎵镔鑌镖鏢镗鏜镜鏡镝鏑镞鏃镣鐐镰鐮镶鑲长長门門闪閃闫閆闭閉问問闯闖闰閏闱闈' +
  '闲閒闳閎间間闵閔闶閌闷悶闸閘闹鬧闺閨闻聞闼闥闽閩闾閭阀閥阁閣阂閡阃閫阄鬮阅閱阆閬阉閹阎閻阏閼阐闡' +
  '阑闌阒闃阔闊阕闋阖闔阗闐阙闕阚闞队隊阳陽阴陰阵陣阶階际際陆陸陇隴陈陳陉陘陕陝险險随隨隐隱隶隸难難' +
  '雇僱雏雛雾霧霁霽霉黴靓靚静靜韧韌韩韓韪韙韫韞韵韻页頁顶頂顷頃顸頇项項顺順须須顼頊顽頑顾顧顿頓颀頎' +
  '颁頒颂頌颃頏预預颅顱领領颇頗颈頸颉頡颊頰颋頋颌頜颍潁颏頦颐頤频頻颓頹颔頷颖穎颗顆题題颙顒颚顎颛顓' +
  '颜顏额額颞顳颟顢颠顛颡顙颢顥颤顫颦顰颧顴风風飏颺飑颮飒颯飓颶飔颸飕颼飘飄飙飆飞飛饥飢饭飯饮飲饯餞' +
  '饰飾饱飽饲飼饴飴饵餌饶饒饷餉饺餃饼餅饿餓馁餒馅餡馆館馈饋馋饞馍饃馏餾馐饈馒饅馔饌马馬驭馭驮馱驯馴' +
  '驰馳驱驅驳駁驴驢驶駛驷駟驸駙驹駒驻駐驼駝驾駕驿驛骀駘骁驍骂罵骄驕骅驊骆駱骇駭骈駢骊驪骋騁验驗骏駿' +
  '骐騏骑騎骒騍骓騅骖驂骗騙骘騭骚騷骛騖骜驁骝騮骞騫骟騸骠驃骡騾骢驄骣驏骤驟骥驥骧驤鬓鬢鱼魚鲁魯鲍鮑' +
  '鲜鮮鲤鯉鲨鯊鲸鯨鳄鱷鳞鱗鸟鳥鸠鳩鸡雞鸣鳴鸥鷗鸦鴉鸭鴨鸳鴛鸯鴦鸵鴕鸽鴿鸾鸞鸿鴻鹃鵑鹅鵝鹄鵠鹉鵡鹏鵬' +
  '鹤鶴鹰鷹麦麥黄黃党黨齐齊齿齒龄齡龙龍龟龜';

const S2T_MAP: Record<string, string> = {};
const T2S_MAP: Record<string, string> = {};
for (let i = 0; i + 1 < S2T_PAIRS.length; i += 2) {
  const s = S2T_PAIRS[i];
  const t = S2T_PAIRS[i + 1];
  if (!S2T_MAP[s]) S2T_MAP[s] = t;
  if (!T2S_MAP[t]) T2S_MAP[t] = s;
}

export function convertChineseScript(text: string, mode: 'none' | 's2t' | 't2s'): string {
  if (mode === 'none') return text;
  const dict = mode === 's2t' ? S2T_MAP : T2S_MAP;
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    result += dict[ch] || ch;
  }
  return result;
}

/**
 * Automatically detects buffer encoding (UTF-8, UTF-16LE, UTF-16BE, GB18030/GBK, Big5)
 */
export function decodeBufferWithEncoding(
  buffer: ArrayBuffer,
  forceEncoding: TypographyOptions['forceEncoding'] = 'auto'
): { text: string; encoding: string } {
  const bytes = new Uint8Array(buffer);

  if (forceEncoding !== 'auto') {
    const decoder = new TextDecoder(forceEncoding, { fatal: false });
    return { text: decoder.decode(bytes), encoding: forceEncoding.toUpperCase() };
  }

  // Check BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'UTF-8 (BOM)' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'UTF-16LE' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'UTF-16BE' };
  }

  // Try strict UTF-8 first
  try {
    const strictUtf8 = new TextDecoder('utf-8', { fatal: true });
    const text = strictUtf8.decode(bytes);
    return { text, encoding: 'UTF-8' };
  } catch {
    // Fallback to GB18030 (covers GBK / GB2312 Chinese novels)
    try {
      const gbDecoder = new TextDecoder('gb18030', { fatal: false });
      return { text: gbDecoder.decode(bytes), encoding: 'GB18030 / GBK' };
    } catch {
      const fallback = new TextDecoder('utf-8', { fatal: false });
      return { text: fallback.decode(bytes), encoding: 'UTF-8' };
    }
  }
}

/**
 * Decompresses PalmDOC LZ77 compressed record used in .mobi / .azw3 / .pdb
 */
function decompressPalmDocRecord(input: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < input.length) {
    const b = input[i++];
    if (b === 0x00 || (b >= 0x09 && b <= 0x7f)) {
      out.push(b);
    } else if (b >= 0x01 && b <= 0x08) {
      for (let j = 0; j < b && i < input.length; j++) {
        out.push(input[i++]);
      }
    } else if (b >= 0xc0 && b <= 0xff) {
      out.push(0x20);
      out.push(b ^ 0x80);
    } else if (b >= 0x80 && b <= 0xbf) {
      if (i >= input.length) break;
      const next = input[i++];
      const combined = ((b << 8) | next) & 0x3fff;
      const distance = combined >> 3;
      const length = (combined & 0x07) + 3;
      if (distance > 0 && distance <= out.length) {
        for (let j = 0; j < length; j++) {
          out.push(out[out.length - distance]);
        }
      }
    }
  }
  return new Uint8Array(out);
}

/**
 * Strips HTML tags and normalizes paragraphs
 */
function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|tr|section|article)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/**
 * Detects JPEG / PNG / WebP image mime type from binary magic bytes
 */
function detectImageMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * Parses a binary .mobi / .azw3 / .pdb file buffer
 */
function parseMobiOrAzw3Buffer(
  buffer: ArrayBuffer,
  defaultTitle: string
): {
  title: string;
  author: string;
  text: string;
  encoding: string;
  embeddedCover?: { bytes: Uint8Array; mime: string };
} {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Verify if it's a valid PalmDB header (at least 78 bytes, magic 'BOOKMOBI' or 'TEXtREAd' at offset 60)
  if (bytes.length > 86) {
    const magic = String.fromCharCode(...bytes.subarray(60, 68));
    if (magic === 'BOOKMOBI' || magic === 'TEXtREAd') {
      const numRecords = view.getUint16(76, false);
      if (numRecords > 1 && 78 + numRecords * 8 <= bytes.length) {
        const recordOffsets: number[] = [];
        for (let r = 0; r < numRecords; r++) {
          recordOffsets.push(view.getUint32(78 + r * 8, false));
        }
        recordOffsets.push(bytes.length);

        const rec0Start = recordOffsets[0];
        if (rec0Start + 16 <= bytes.length) {
          const compression = view.getUint16(rec0Start, false);
          const encryptionType = view.getUint16(rec0Start + 12, false);
          if (encryptionType !== 0) {
            throw new Error(
              '该 MOBI/AZW3 文件受 DRM 加密保护，无法直接解析，建议选择该书的 EPUB 或 TXT 版本'
            );
          }
          if (compression === 17480) {
            throw new Error(
              '该 MOBI/AZW3 采用 HuffCDIC 压缩格式，当前解析引擎暂不支持，建议选择该书的 EPUB 或 TXT 版本'
            );
          }

          const textRecordCount = Math.min(view.getUint16(rec0Start + 8, false), numRecords - 1);

          // Check MOBI header for encoding (offset 28 from rec0Start is textEncoding: 65001 = UTF-8, 1252 = CP1252)
          let textEncoding = 65001;
          let fullTitle = defaultTitle;
          let author = '佚名';
          let firstImageIndex = -1;
          let coverOffset = -1;

          if (rec0Start + 132 <= bytes.length) {
            const mobiMagic = String.fromCharCode(...bytes.subarray(rec0Start + 16, rec0Start + 20));
            if (mobiMagic === 'MOBI') {
              textEncoding = view.getUint32(rec0Start + 28, false);
              firstImageIndex = view.getUint32(rec0Start + 108, false);
              const fullNameOffset = view.getUint32(rec0Start + 84, false);
              const fullNameLength = view.getUint32(rec0Start + 88, false);
              if (
                fullNameLength > 0 &&
                fullNameLength < 512 &&
                rec0Start + fullNameOffset + fullNameLength <= bytes.length
              ) {
                const titleBytes = bytes.subarray(
                  rec0Start + fullNameOffset,
                  rec0Start + fullNameOffset + fullNameLength
                );
                fullTitle = new TextDecoder(textEncoding === 65001 ? 'utf-8' : 'gb18030').decode(
                  titleBytes
                );
              }

              // Check EXTH header if present
              const mobiHeaderLen = view.getUint32(rec0Start + 20, false);
              const exthFlags = view.getUint32(rec0Start + 128, false);
              const exthStart = rec0Start + 16 + mobiHeaderLen;
              if ((exthFlags & 0x40) !== 0 && exthStart + 12 <= bytes.length) {
                const exthMagic = String.fromCharCode(...bytes.subarray(exthStart, exthStart + 4));
                if (exthMagic === 'EXTH') {
                  const exthCount = view.getUint32(exthStart + 8, false);
                  let pos = exthStart + 12;
                  for (let k = 0; k < exthCount && pos + 8 <= bytes.length; k++) {
                    const recType = view.getUint32(pos, false);
                    const recLen = view.getUint32(pos + 4, false);
                    if (recLen < 8 || pos + recLen > bytes.length) break;
                    const payload = bytes.subarray(pos + 8, pos + recLen);
                    if (recType === 100) {
                      author = new TextDecoder('utf-8').decode(payload).trim() || author;
                    } else if (recType === 503) {
                      fullTitle = new TextDecoder('utf-8').decode(payload).trim() || fullTitle;
                    } else if (recType === 201 && payload.length >= 4) {
                      const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
                      coverOffset = dv.getUint32(0, false);
                    }
                    pos += recLen;
                  }
                }
              }
            }
          }

          // Extract embedded cover image record if EXTH 201 (CoverOffset) + firstImageIndex are valid
          let embeddedCover: { bytes: Uint8Array; mime: string } | undefined;
          if (firstImageIndex > 0 && coverOffset >= 0) {
            const coverRecIdx = firstImageIndex + coverOffset;
            if (coverRecIdx > 0 && coverRecIdx < numRecords) {
              const imgStart = recordOffsets[coverRecIdx];
              const imgEnd = recordOffsets[coverRecIdx + 1];
              if (imgStart < imgEnd && imgEnd <= bytes.length) {
                const imgSlice = bytes.slice(imgStart, imgEnd);
                const mime = detectImageMime(imgSlice);
                if (mime) {
                  embeddedCover = { bytes: imgSlice, mime };
                }
              }
            }
          }

          const chunks: Uint8Array[] = [];
          let totalBytes = 0;
          for (let r = 1; r <= textRecordCount; r++) {
            const start = recordOffsets[r];
            const end = recordOffsets[r + 1];
            if (start < end && end <= bytes.length) {
              const slice = bytes.subarray(start, end);
              const decompressed =
                compression === 2 ? decompressPalmDocRecord(slice) : slice;
              chunks.push(decompressed);
              totalBytes += decompressed.length;
            }
          }

          const merged = new Uint8Array(totalBytes);
          let offset = 0;
          for (const chunk of chunks) {
            merged.set(chunk, offset);
            offset += chunk.length;
          }

          const encodingName = textEncoding === 65001 ? 'UTF-8 (PalmDOC)' : 'GB18030 (PalmDOC)';
          const rawDecoded = new TextDecoder(textEncoding === 65001 ? 'utf-8' : 'gb18030', {
            fatal: false,
          }).decode(merged);
          return {
            title: fullTitle.replace(/\0/g, '').trim() || defaultTitle,
            author: author.replace(/\0/g, '').trim() || '佚名',
            text: stripHtmlTags(rawDecoded),
            encoding: encodingName,
            embeddedCover,
          };
        }
      }
    }
  }

  // Fallback if file is plain text or HTML with .mobi/.azw3 extension
  const decoded = decodeBufferWithEncoding(buffer, 'auto');
  return {
    title: defaultTitle,
    author: '佚名',
    text: stripHtmlTags(decoded.text),
    encoding: decoded.encoding,
  };
}

/**
 * Parses a real .epub ZIP file using JSZip (including OPF metadata, chapters, and embedded cover image)
 */
async function parseEpubBuffer(
  buffer: ArrayBuffer,
  defaultTitle: string
): Promise<{
  title: string;
  author: string;
  publisher: string;
  description: string;
  chapters: NovelChapter[];
  encoding: string;
  embeddedCover?: { bytes: Uint8Array; mime: string };
}> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    let title = defaultTitle;
    let author = '佚名';
    let publisher = 'Ksoft';
    let description = '';
    let embeddedCover: { bytes: Uint8Array; mime: string } | undefined;

    // Find OPF file
    let opfPath = '';
    const containerFile = zip.file('META-INF/container.xml');
    if (containerFile) {
      const containerXml = await containerFile.async('string');
      const match = containerXml.match(/full-path=["']([^"']+\.opf)["']/i);
      if (match) opfPath = match[1];
    }

    if (!opfPath) {
      const opfFiles = Object.keys(zip.files).filter((k) => k.toLowerCase().endsWith('.opf'));
      if (opfFiles.length > 0) opfPath = opfFiles[0];
    }

    const htmlPaths: string[] = [];
    if (opfPath && zip.file(opfPath)) {
      const opfContent = await zip.file(opfPath)!.async('string');
      const opfDir = opfPath.includes('/') ? opfPath.substring(0, opfPath.lastIndexOf('/') + 1) : '';

      const titleMatch = opfContent.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
      if (titleMatch?.[1]) title = stripHtmlTags(titleMatch[1]).trim() || title;

      const creatorMatch = opfContent.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
      if (creatorMatch?.[1]) author = stripHtmlTags(creatorMatch[1]).trim() || author;

      const pubMatch = opfContent.match(/<dc:publisher[^>]*>([\s\S]*?)<\/dc:publisher>/i);
      if (pubMatch?.[1]) publisher = stripHtmlTags(pubMatch[1]).trim() || publisher;

      const descMatch = opfContent.match(/<dc:description[^>]*>([\s\S]*?)<\/dc:description>/i);
      if (descMatch?.[1]) description = stripHtmlTags(descMatch[1]).trim();

      // Check EPUB 2 <meta name="cover" content="cover-id"/>
      const metaCoverMatch =
        opfContent.match(/<meta\s+[^>]*name=["']cover["'][^>]*content=["']([^"']+)["'][^>]*>/i) ||
        opfContent.match(/<meta\s+[^>]*content=["']([^"']+)["'][^>]*name=["']cover["'][^>]*>/i);
      const metaCoverId = metaCoverMatch?.[1];

      // Build manifest map id -> href and locate cover image candidate
      const manifestMap: Record<string, string> = {};
      const manifestMediaMap: Record<string, string> = {};
      let coverImagePath = '';
      let fallbackCoverPath = '';

      const itemRegex = /<item\s+[^>]*>/gi;
      let itemMatch: RegExpExecArray | null;
      while ((itemMatch = itemRegex.exec(opfContent)) !== null) {
        const tag = itemMatch[0];
        const idM = tag.match(/id=["']([^"']+)["']/i);
        const hrefM = tag.match(/href=["']([^"']+)["']/i);
        const mediaM = tag.match(/media-type=["']([^"']+)["']/i);
        const propsM = tag.match(/properties=["']([^"']+)["']/i);
        if (idM && hrefM) {
          const fullHref = opfDir + decodeURIComponent(hrefM[1]).replace(/^\.\//, '');
          manifestMap[idM[1]] = fullHref;
          const mediaType = (mediaM?.[1] || '').toLowerCase();
          manifestMediaMap[idM[1]] = mediaType;

          // EPUB 3 cover-image property takes highest priority
          if (propsM && /\bcover-image\b/i.test(propsM[1]) && mediaType.startsWith('image/')) {
            coverImagePath = fullHref;
          } else if (
            !fallbackCoverPath &&
            mediaType.startsWith('image/') &&
            (/cover/i.test(idM[1]) || /cover/i.test(fullHref))
          ) {
            fallbackCoverPath = fullHref;
          }
        }
      }

      if (!coverImagePath && metaCoverId && manifestMap[metaCoverId]) {
        const mediaType = manifestMediaMap[metaCoverId] || '';
        if (!mediaType || mediaType.startsWith('image/')) {
          coverImagePath = manifestMap[metaCoverId];
        }
      }
      const resolvedCoverPath = coverImagePath || fallbackCoverPath;
      if (resolvedCoverPath) {
        const coverEntry =
          zip.file(resolvedCoverPath) ||
          zip.file(resolvedCoverPath.replace(/^\/+/, ''));
        if (coverEntry) {
          const imgBytes = await coverEntry.async('uint8array');
          const mime = detectImageMime(imgBytes);
          if (mime) {
            embeddedCover = { bytes: imgBytes, mime };
          }
        }
      }

      // Read spine order
      const itemrefRegex = /<itemref\s+[^>]*idref=["']([^"']+)["'][^>]*>/gi;
      let refMatch: RegExpExecArray | null;
      while ((refMatch = itemrefRegex.exec(opfContent)) !== null) {
        const targetHref = manifestMap[refMatch[1]];
        if (targetHref && zip.file(targetHref)) {
          htmlPaths.push(targetHref);
        }
      }
    }

    // Fallback to all xhtml/html files if spine is empty
    if (htmlPaths.length === 0) {
      Object.keys(zip.files)
        .filter((k) => /\.(xhtml|html|htm)$/i.test(k) && !k.toLowerCase().includes('nav'))
        .sort()
        .forEach((k) => htmlPaths.push(k));
    }

    const chapters: NovelChapter[] = [];
    for (let i = 0; i < htmlPaths.length; i++) {
      const fileObj = zip.file(htmlPaths[i]);
      if (!fileObj) continue;
      const rawHtml = await fileObj.async('string');
      const headingMatch = rawHtml.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
      const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      let chapTitle =
        (headingMatch ? stripHtmlTags(headingMatch[1]).trim() : '') ||
        (titleMatch ? stripHtmlTags(titleMatch[1]).trim() : '') ||
        `第 ${chapters.length + 1} 章`;

      let bodyHtml = rawHtml;
      if (headingMatch) {
        bodyHtml = rawHtml.replace(headingMatch[0], '');
      }
      const cleanText = stripHtmlTags(bodyHtml)
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n');

      if (cleanText.length > 0) {
        chapters.push({
          id: `chap-${chapters.length + 1}`,
          index: chapters.length + 1,
          title: chapTitle,
          content: cleanText,
          wordCount: countWords(cleanText),
        });
      }
    }

    if (chapters.length === 0) {
      throw new Error('Empty EPUB chapters');
    }

    return {
      title,
      author,
      publisher,
      description,
      chapters,
      encoding: 'UTF-8 (EPUB/ZIP)',
      embeddedCover,
    };
  } catch {
    // Fallback to text decoding if it's not a ZIP archive
    const decoded = decodeBufferWithEncoding(buffer, 'auto');
    return {
      title: defaultTitle,
      author: '佚名',
      publisher: 'Ksoft',
      description: '',
      chapters: [],
      encoding: decoded.encoding,
    };
  }
}

export function countWords(text: string): number {
  const cleaned = text.replace(/\s+/g, '');
  return cleaned.length;
}

/**
 * Formats paragraph content according to TypographyOptions
 */
export function formatChapterParagraphs(rawContent: string, options: TypographyOptions): string {
  let text = convertChineseScript(rawContent, options.chineseConversion);

  if (options.normalizePunctuation) {
    text = text
      .replace(/\.{3,}/g, '……')
      .replace(/--+/g, '——')
      .replace(/!/g, '！')
      .replace(/\?/g, '？');
  }

  const lines = text.split(/\r?\n/);
  const processedLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
    if (!trimmed) {
      if (!options.removeExtraBlankLines) {
        processedLines.push('');
      }
      continue;
    }
    if (options.indentTwoSpaces) {
      processedLines.push(`　　${trimmed}`);
    } else {
      processedLines.push(trimmed);
    }
  }

  return processedLines.join(options.paragraphSpacing === 'relaxed' ? '\n\n' : '\n');
}

/**
 * Splits raw novel text into structured chapters using user's regex rule
 */
export function splitTextIntoChapters(
  rawText: string,
  options: TypographyOptions,
  fallbackTitle: string
): {
  title: string;
  author: string;
  description: string;
  chapters: NovelChapter[];
} {
  let detectedTitle = fallbackTitle;
  let detectedAuthor = '佚名';
  let detectedDesc = '';

  const lines = rawText.split(/\r?\n/);
  let headerRegex: RegExp;
  try {
    headerRegex = new RegExp(options.chapterRegex, 'i');
  } catch {
    headerRegex =
      /^\s*(第[零一二三四五六七八九十百千万0-9]+[章回节卷集部篇]|Chapter\s+\d+|楔子|序章|引子|尾声|番外)/i;
  }

  const chapters: NovelChapter[] = [];
  let currentTitle = '序章 / 正文导读';
  let currentLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Extract metadata in first 30 lines
    if (i < 30) {
      const titleMatch = line.match(/^(?:书名|小说名称|Title)[:：]\s*(.+)$/i);
      if (titleMatch) {
        detectedTitle = titleMatch[1].trim().replace(/^《|》$/g, '');
        continue;
      }
      const authorMatch = line.match(/^(?:作者|Author|著)[:：]\s*(.+)$/i);
      if (authorMatch) {
        detectedAuthor = authorMatch[1].trim();
        continue;
      }
      const descMatch = line.match(/^(?:简介|内容简介|文案|Description)[:：]\s*(.+)$/i);
      if (descMatch) {
        detectedDesc = descMatch[1].trim();
        continue;
      }
    }

    if (line.length > 0 && line.length <= 60 && headerRegex.test(line)) {
      if (currentLines.join('').trim().length > 0) {
        const formatted = formatChapterParagraphs(currentLines.join('\n'), options);
        chapters.push({
          id: `chap-${chapters.length + 1}`,
          index: chapters.length + 1,
          title: convertChineseScript(currentTitle, options.chineseConversion),
          content: formatted,
          wordCount: countWords(formatted),
        });
      }
      currentTitle = line;
      currentLines = [];
    } else {
      currentLines.push(lines[i]);
    }
  }

  if (currentLines.join('').trim().length > 0) {
    const formatted = formatChapterParagraphs(currentLines.join('\n'), options);
    chapters.push({
      id: `chap-${chapters.length + 1}`,
      index: chapters.length + 1,
      title: convertChineseScript(
        chapters.length === 0 && currentTitle === '序章 / 正文导读' ? '第一卷 正文' : currentTitle,
        options.chineseConversion
      ),
      content: formatted,
      wordCount: countWords(formatted),
    });
  }

  if (chapters.length === 0) {
    const formatted = formatChapterParagraphs(rawText || '（空白章节）', options);
    chapters.push({
      id: 'chap-1',
      index: 1,
      title: '第一章 正文',
      content: formatted,
      wordCount: countWords(formatted),
    });
  }

  return {
    title: convertChineseScript(detectedTitle, options.chineseConversion),
    author: convertChineseScript(detectedAuthor, options.chineseConversion),
    description: convertChineseScript(detectedDesc, options.chineseConversion),
    chapters,
  };
}

/**
 * Master parser for any uploaded file or buffer
 */
export async function parseNovelFile(
  fileName: string,
  buffer: ArrayBuffer,
  defaultTargetFormat: string,
  options: TypographyOptions
): Promise<NovelDocument> {
  const dotIdx = fileName.lastIndexOf('.');
  const baseName = dotIdx > 0 ? fileName.substring(0, dotIdx) : fileName;
  const ext = dotIdx > 0 ? fileName.substring(dotIdx + 1).toLowerCase() : 'txt';

  let title = baseName;
  let author = '佚名';
  let publisher = 'Ksoft';
  let description = '';
  let detectedEncoding = 'UTF-8';
  let chapters: NovelChapter[] = [];
  let embeddedCover: { bytes: Uint8Array; mime: string } | undefined;

  if (ext === 'epub') {
    const epubRes = await parseEpubBuffer(buffer, baseName);
    title = epubRes.title;
    author = epubRes.author;
    publisher = epubRes.publisher;
    description = epubRes.description;
    detectedEncoding = epubRes.encoding;
    embeddedCover = epubRes.embeddedCover;

    if (epubRes.chapters.length > 0) {
      chapters = epubRes.chapters.map((c, idx) => {
        const formatted = formatChapterParagraphs(c.content, options);
        return {
          ...c,
          index: idx + 1,
          title: convertChineseScript(c.title, options.chineseConversion),
          content: formatted,
          wordCount: countWords(formatted),
        };
      });
    } else {
      const decoded = decodeBufferWithEncoding(buffer, options.forceEncoding);
      const splitRes = splitTextIntoChapters(decoded.text, options, baseName);
      chapters = splitRes.chapters;
    }
  } else if (ext === 'mobi' || ext === 'azw3' || ext === 'pdb') {
    const mobiRes = parseMobiOrAzw3Buffer(buffer, baseName);
    title = mobiRes.title;
    author = mobiRes.author;
    detectedEncoding = mobiRes.encoding;
    embeddedCover = mobiRes.embeddedCover;
    const splitRes = splitTextIntoChapters(mobiRes.text, options, title);
    if (splitRes.author !== '佚名') author = splitRes.author;
    if (splitRes.description) description = splitRes.description;
    chapters = splitRes.chapters;
  } else if (ext === 'json') {
    const decoded = decodeBufferWithEncoding(buffer, options.forceEncoding);
    detectedEncoding = decoded.encoding;
    try {
      const parsed = JSON.parse(decoded.text);
      title = parsed.title || baseName;
      author = parsed.author || '佚名';
      description = parsed.description || '';
      if (Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
        chapters = parsed.chapters.map((c: { title?: string; content?: string }, idx: number) => {
          const formatted = formatChapterParagraphs(String(c.content || ''), options);
          return {
            id: `chap-${idx + 1}`,
            index: idx + 1,
            title: convertChineseScript(c.title || `第 ${idx + 1} 章`, options.chineseConversion),
            content: formatted,
            wordCount: countWords(formatted),
          };
        });
      }
    } catch {
      const splitRes = splitTextIntoChapters(decoded.text, options, baseName);
      chapters = splitRes.chapters;
    }
  } else {
    const decoded = decodeBufferWithEncoding(buffer, options.forceEncoding);
    detectedEncoding = decoded.encoding;
    const cleanInput =
      ext === 'html' || ext === 'htm' || ext === 'fb2' || ext === 'xml'
        ? stripHtmlTags(decoded.text)
        : decoded.text;
    const splitRes = splitTextIntoChapters(cleanInput, options, baseName);
    title = splitRes.title;
    author = splitRes.author;
    description = splitRes.description;
    chapters = splitRes.chapters;
  }

  const totalWords = chapters.reduce((sum, ch) => sum + ch.wordCount, 0);
  // Pick a sensible default target format different from sourceFormat
  const targetFormat =
    defaultTargetFormat === ext ? (ext === 'epub' ? 'azw3' : 'epub') : defaultTargetFormat;

  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fileName,
    fileSize: buffer.byteLength,
    sourceFormat: ext,
    targetFormat,
    detectedEncoding,
    title,
    author,
    language: 'zh-CN',
    publisher,
    description,
    chapters,
    totalWords,
    embeddedCover,
    rawBuffer: buffer,
    status: 'ready',
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a Kindle-ready EPUB (EPUB 2 + EPUB 3 dual-compatible) ZIP archive using JSZip
 */
async function generateEpubBlob(doc: NovelDocument, options: TypographyOptions): Promise<Blob> {
  const zip = new JSZip();
  const hasCover = Boolean(doc.cover && doc.cover.jpegBytes.byteLength > 0);

  // 1. mimetype must be first and uncompressed (EPUB OCF spec)
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // 2. META-INF/container.xml
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  // 3. OEBPS/style.css
  const lineHeight =
    options.paragraphSpacing === 'compact'
      ? '1.6'
      : options.paragraphSpacing === 'relaxed'
      ? '2.0'
      : '1.8';
  zip.file(
    'OEBPS/style.css',
    `body {
  font-family: "Noto Serif SC", "Songti SC", "SimSun", serif;
  line-height: ${lineHeight};
  margin: 5%;
  color: #1e293b;
  text-align: justify;
}
h1, h2 {
  font-weight: bold;
  line-height: 1.35;
  margin-top: 1.5em;
  margin-bottom: 1em;
  color: #0f172a;
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 0.4em;
}
p {
  margin-top: 0;
  margin-bottom: 0.65em;
  text-indent: ${options.indentTwoSpaces ? '2em' : '0'};
}
.book-meta {
  margin: 2em 0;
  padding: 1.2em;
  border: 1px solid #cbd5e1;
}
.cover-page {
  margin: 0;
  padding: 0;
  text-align: center;
}`
  );

  const manifestItems: string[] = [
    `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="css" href="style.css" media-type="text/css"/>`,
  ];
  const spineItems: string[] = [];
  const navPoints: string[] = [];
  const navHtmlList: string[] = [];
  let playOrder = 1;

  // 4. Optional Kindle-standard Full-Bleed SVG Cover Page + Cover JPEG
  if (hasCover && doc.cover) {
    zip.file('OEBPS/images/cover.jpg', doc.cover.jpegBytes, {
      binary: true,
      compression: 'STORE',
    });

    zip.file(
      'OEBPS/cover.xhtml',
      `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head>
  <title>封面 - ${escapeXml(doc.title)}</title>
  <style type="text/css">
    @page { margin: 0; padding: 0; }
    html, body { margin: 0; padding: 0; height: 100%; width: 100%; text-align: center; }
    svg { width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>
  <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="100%" height="100%" viewBox="0 0 ${doc.cover.width} ${doc.cover.height}" preserveAspectRatio="xMidYMid meet">
    <image width="${doc.cover.width}" height="${doc.cover.height}" xlink:href="images/cover.jpg"/>
  </svg>
</body>
</html>`
    );

    manifestItems.push(
      `<item id="cover-image" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>`,
      `<item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml" properties="svg"/>`
    );
    spineItems.push(`<itemref idref="cover-page" linear="yes"/>`);
    navPoints.push(
      `<navPoint id="navPoint-cover" playOrder="${playOrder++}">
      <navLabel><text>封面</text></navLabel>
      <content src="cover.xhtml"/>
    </navPoint>`
    );
    navHtmlList.push(`      <li><a href="cover.xhtml">封面</a></li>`);
  }

  // 5. Intro / Book Metadata XHTML
  zip.file(
    'OEBPS/intro.xhtml',
    `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="zh-CN">
<head>
  <title>${escapeXml(doc.title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
  <div class="book-meta">
    <h1>${escapeXml(doc.title)}</h1>
    <p><strong>作者：</strong>${escapeXml(doc.author)}</p>
    <p><strong>出版方：</strong>${escapeXml(doc.publisher || 'Ksoft')}</p>
    <p><strong>总字数：</strong>${doc.totalWords.toLocaleString()} 字（共 ${doc.chapters.length} 章）</p>
    ${doc.description ? `<p><strong>内容简介：</strong>${escapeXml(doc.description)}</p>` : ''}
  </div>
</body>
</html>`
  );

  manifestItems.push(`<item id="intro" href="intro.xhtml" media-type="application/xhtml+xml"/>`);
  spineItems.push(`<itemref idref="intro"/>`);
  navPoints.push(
    `<navPoint id="navPoint-intro" playOrder="${playOrder++}">
      <navLabel><text>书籍信息</text></navLabel>
      <content src="intro.xhtml"/>
    </navPoint>`
  );
  navHtmlList.push(`      <li><a href="intro.xhtml">书籍信息</a></li>`);

  // 6. Chapter XHTML files
  doc.chapters.forEach((chap, idx) => {
    const fileId = `chapter_${idx + 1}`;
    const fileName = `${fileId}.xhtml`;
    const paragraphsHtml = chap.content
      .split(/\r?\n/)
      .map((line) => line.replace(/^[\s\u3000]+/, '').trim())
      .filter(Boolean)
      .map((p) => `  <p>${escapeXml(p)}</p>`)
      .join('\n');

    zip.file(
      `OEBPS/${fileName}`,
      `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="zh-CN">
<head>
  <title>${escapeXml(chap.title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
  <h2>${escapeXml(chap.title)}</h2>
${paragraphsHtml}
</body>
</html>`
    );

    manifestItems.push(`<item id="${fileId}" href="${fileName}" media-type="application/xhtml+xml"/>`);
    spineItems.push(`<itemref idref="${fileId}"/>`);
    navPoints.push(
      `<navPoint id="navPoint-${idx + 1}" playOrder="${playOrder++}">
      <navLabel><text>${escapeXml(chap.title)}</text></navLabel>
      <content src="${fileName}"/>
    </navPoint>`
    );
    navHtmlList.push(`      <li><a href="${fileName}">${escapeXml(chap.title)}</a></li>`);
  });

  // 7. EPUB 3 Navigation Document (required by Amazon Send to Kindle EPUB 3 validator)
  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head>
  <title>目录 - ${escapeXml(doc.title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>目录</h1>
    <ol>
${navHtmlList.join('\n')}
    </ol>
  </nav>
</body>
</html>`
  );

  const bookUuid = `urn:uuid:${doc.id}`;
  const modifiedIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const firstChapHref = doc.chapters.length > 0 ? 'chapter_1.xhtml' : 'intro.xhtml';

  // 8. OEBPS/content.opf (Dual EPUB 3.0 + EPUB 2.0 Kindle Cover Compatibility)
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>${escapeXml(doc.title)}</dc:title>
    <dc:creator id="creator">${escapeXml(doc.author)}</dc:creator>
    <meta refines="#creator" property="role" scheme="marc:relators">aut</meta>
    <dc:language>${escapeXml(doc.language || 'zh-CN')}</dc:language>
    <dc:publisher>${escapeXml(doc.publisher || 'Ksoft')}</dc:publisher>
    <dc:description>${escapeXml(doc.description || '')}</dc:description>
    <dc:identifier id="BookId">${bookUuid}</dc:identifier>
    <meta property="dcterms:modified">${modifiedIso}</meta>
    ${hasCover ? '<meta name="cover" content="cover-image"/>' : ''}
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${spineItems.join('\n    ')}
  </spine>
  <guide>
    ${hasCover ? '<reference type="cover" title="封面" href="cover.xhtml"/>' : ''}
    <reference type="toc" title="目录" href="nav.xhtml"/>
    <reference type="text" title="正文" href="${firstChapHref}"/>
  </guide>
</package>`
  );

  // 9. OEBPS/toc.ncx (EPUB 2 backwards compatibility for older Kindle & e-readers)
  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${bookUuid}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(doc.title)}</text></docTitle>
  <navMap>
    ${navPoints.join('\n    ')}
  </navMap>
</ncx>`
  );

  return await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE',
  });
}

function generateDeterministicAsin(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const base36 = (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `B0MJ${base36}`;
}

/**
 * Builds a Kindle-verified binary PalmDB + PalmDOC + MOBI/KF8 + EXTH + Cover/Thumb JPEG + FLIS/FCIS/EOF container
 */
function generateMobiOrAzw3Blob(
  doc: NovelDocument,
  formatSpec: EbookFormatSpec,
  options: TypographyOptions
): Blob {
  const isAzw3 = formatSpec.id === 'azw3' || formatSpec.containerType === 'azw3-kf8';
  const hasCover = Boolean(doc.cover && doc.cover.jpegBytes.byteLength > 0);

  // Build internal HTML markup for Kindle/MOBI engine
  // recindex="00001" references the first image record (1-based in Mobipocket HTML)
  const coverMarkup = hasCover
    ? `<div align="center"><img recindex="00001" alt="Cover"/></div><mbp:pagebreak/>`
    : '';

  const tocHtml = options.includeTocPage
    ? `<a name="toc"/><h2>目录</h2><ul>${doc.chapters
        .map((c, idx) => `<li><a href="#chap_${idx + 1}">${escapeXml(c.title)}</a></li>`)
        .join('')}</ul><mbp:pagebreak/>`
    : '';

  const chaptersHtml = doc.chapters
    .map((c, idx) => {
      const paras = c.content
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .map((p) => `<p>${escapeXml(p)}</p>`)
        .join('\n');
      return `<a name="chap_${idx + 1}"/><h2>${escapeXml(c.title)}</h2>\n${paras}\n<mbp:pagebreak/>`;
    })
    .join('\n');

  const fullBookHtml = `<html><head><guide><reference type="toc" title="目录" href="#toc"/></guide></head><body>${coverMarkup}<h1>${escapeXml(
    doc.title
  )}</h1><p>作者：${escapeXml(doc.author)}</p>${
    doc.description ? `<p>${escapeXml(doc.description)}</p>` : ''
  }<mbp:pagebreak/>${tocHtml}${chaptersHtml}</body></html>`;

  const encoder = new TextEncoder();
  const htmlBytes = encoder.encode(fullBookHtml);

  // Split htmlBytes into 4096-byte PalmDOC text records
  const RECORD_SIZE = 4096;
  const textRecords: Uint8Array[] = [];
  for (let offset = 0; offset < htmlBytes.length; offset += RECORD_SIZE) {
    textRecords.push(htmlBytes.subarray(offset, Math.min(offset + RECORD_SIZE, htmlBytes.length)));
  }
  if (textRecords.length === 0) {
    textRecords.push(encoder.encode(' '));
  }

  // Image records immediately follow text records (Record 0 + textRecords)
  const imageRecords: Uint8Array[] = [];
  const firstImageIndex = hasCover ? textRecords.length + 1 : 0xffffffff;
  if (hasCover && doc.cover) {
    imageRecords.push(doc.cover.jpegBytes); // Offset 0: Full 1000x1600 Cover JPEG
    imageRecords.push(doc.cover.thumbBytes); // Offset 1: 300x480 Kindle Library Thumbnail JPEG
  }

  // Standard Kindle trailing records: FLIS (36 bytes), FCIS (44 bytes), EOF (4 bytes)
  const flisRecord = new Uint8Array(36);
  const flisView = new DataView(flisRecord.buffer);
  flisRecord.set(encoder.encode('FLIS'), 0);
  flisView.setUint32(4, 8, false);
  flisView.setUint16(8, 65, false);
  flisView.setUint16(10, 0, false);
  flisView.setUint32(12, 0, false);
  flisView.setUint32(16, 0xffffffff, false);
  flisView.setUint16(20, 1, false);
  flisView.setUint16(22, 3, false);
  flisView.setUint32(24, 3, false);
  flisView.setUint32(28, 1, false);
  flisView.setUint32(32, 0xffffffff, false);

  const fcisRecord = new Uint8Array(44);
  const fcisView = new DataView(fcisRecord.buffer);
  fcisRecord.set(encoder.encode('FCIS'), 0);
  fcisView.setUint32(4, 20, false);
  fcisView.setUint32(8, 16, false);
  fcisView.setUint32(12, 1, false);
  fcisView.setUint32(16, 0, false);
  fcisView.setUint32(20, htmlBytes.length, false);
  fcisView.setUint32(24, 0, false);
  fcisView.setUint32(28, 32, false);
  fcisView.setUint32(32, 8, false);
  fcisView.setUint16(36, 1, false);
  fcisView.setUint16(38, 1, false);
  fcisView.setUint32(40, 0, false);

  const eofRecord = new Uint8Array([0xe9, 0x8e, 0x0d, 0x0a]);

  const flisRecordIndex = 1 + textRecords.length + imageRecords.length;
  const fcisRecordIndex = flisRecordIndex + 1;

  const titleBytes = encoder.encode(doc.title);
  const authorBytes = encoder.encode(doc.author || '佚名');
  const publisherBytes = encoder.encode(doc.publisher || 'Ksoft');
  const descBytes = encoder.encode(doc.description || doc.title);
  const asinBytes = encoder.encode(generateDeterministicAsin(`${doc.title}-${doc.author}`));
  const cdeTypeBytes = encoder.encode('EBOK');

  const uint32Bytes = (val: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, val, false);
    return b;
  };

  // Build EXTH block (4-byte aligned)
  const buildExthRecord = (type: number, payload: Uint8Array) => {
    const recLen = 8 + payload.length;
    const buf = new Uint8Array(recLen);
    const dv = new DataView(buf.buffer);
    dv.setUint32(0, type, false);
    dv.setUint32(4, recLen, false);
    buf.set(payload, 8);
    return buf;
  };

  const exthRecords: Uint8Array[] = [
    buildExthRecord(100, authorBytes), // Author
    buildExthRecord(101, publisherBytes), // Publisher
    buildExthRecord(103, descBytes), // Description
    buildExthRecord(113, asinBytes), // ASIN (required by Kindle thumbnail cache)
    buildExthRecord(501, cdeTypeBytes), // CDE Type = EBOK (required for Kindle cover display)
    buildExthRecord(503, titleBytes), // Updated Title
    buildExthRecord(504, asinBytes), // Secondary ASIN
  ];

  if (hasCover) {
    exthRecords.push(
      buildExthRecord(201, uint32Bytes(0)), // CoverOffset relative to firstImageIndex
      buildExthRecord(202, uint32Bytes(1)), // ThumbOffset relative to firstImageIndex
      buildExthRecord(203, uint32Bytes(0)) // HasFakeCover = 0 (authentic cover)
    );
  }
  if (isAzw3) {
    exthRecords.push(buildExthRecord(125, uint32Bytes(imageRecords.length))); // Count of resources
  }

  const exthBodyLen = exthRecords.reduce((acc, r) => acc + r.length, 0);
  const exthUnpaddedLen = 12 + exthBodyLen;
  const exthPaddedLen = Math.ceil(exthUnpaddedLen / 4) * 4;
  const exthBlock = new Uint8Array(exthPaddedLen);
  const exthView = new DataView(exthBlock.buffer);
  exthBlock.set(encoder.encode('EXTH'), 0);
  exthView.setUint32(4, exthPaddedLen, false);
  exthView.setUint32(8, exthRecords.length, false);
  let exthPos = 12;
  for (const r of exthRecords) {
    exthBlock.set(r, exthPos);
    exthPos += r.length;
  }

  // Record 0: 16-byte PalmDOC Header + 232-byte MOBI Header + EXTH Block + Full Title
  const mobiHeaderLen = 232;
  const fullNameOffset = 16 + mobiHeaderLen + exthPaddedLen;
  const rec0UnpaddedLen = fullNameOffset + titleBytes.length + 2;
  const rec0Len = Math.ceil(rec0UnpaddedLen / 4) * 4;
  const record0 = new Uint8Array(rec0Len);
  const rec0View = new DataView(record0.buffer);

  // PalmDOC Header (16 bytes)
  rec0View.setUint16(0, 1, false); // 1 = Uncompressed
  rec0View.setUint16(2, 0, false);
  rec0View.setUint32(4, htmlBytes.length, false); // Total text length
  rec0View.setUint16(8, textRecords.length, false); // Number of text records
  rec0View.setUint16(10, RECORD_SIZE, false); // Max record size 4096
  rec0View.setUint32(12, 0, false);

  // MOBI Header (232 bytes starting at offset 16)
  record0.set(encoder.encode('MOBI'), 16);
  rec0View.setUint32(20, mobiHeaderLen, false); // Header length
  rec0View.setUint32(24, isAzw3 ? 248 : 2, false); // Mobi type (2 = Book, 248 = KF8)
  rec0View.setUint32(28, 65001, false); // 65001 = UTF-8
  rec0View.setUint32(32, Math.floor(Math.random() * 1000000), false); // Unique ID
  rec0View.setUint32(36, isAzw3 ? 8 : 6, false); // File version (6 = MOBI6, 8 = KF8/AZW3)
  for (let i = 40; i < 80; i += 4) {
    rec0View.setUint32(i, 0xffffffff, false);
  }
  rec0View.setUint32(80, textRecords.length + 1, false); // First non-book index
  rec0View.setUint32(84, fullNameOffset, false); // Full name offset
  rec0View.setUint32(88, titleBytes.length, false); // Full name length
  rec0View.setUint32(92, 0x0804, false); // Locale: zh-CN (0x0804)
  rec0View.setUint32(104, isAzw3 ? 8 : 6, false); // Min version
  rec0View.setUint32(108, firstImageIndex, false); // First Image Index (offset 108 = 0x6C)
  rec0View.setUint32(128, 0x40, false); // EXTH flags (0x40 = has EXTH)
  rec0View.setUint16(192, 1, false); // First content record
  rec0View.setUint16(194, textRecords.length + imageRecords.length, false); // Last content record
  rec0View.setUint32(196, 1, false);
  rec0View.setUint32(200, fcisRecordIndex, false); // FCIS record index
  rec0View.setUint32(204, 1, false); // FCIS record count
  rec0View.setUint32(208, flisRecordIndex, false); // FLIS record index
  rec0View.setUint32(212, 1, false); // FLIS record count
  rec0View.setUint32(244, 0xffffffff, false); // INDX offset

  // Copy EXTH and Title into Record 0
  record0.set(exthBlock, 16 + mobiHeaderLen);
  record0.set(titleBytes, fullNameOffset);

  // Assemble PalmDB file (78-byte header + N * 8-byte record list + 2-byte pad + all records)
  const allRecords = [record0, ...textRecords, ...imageRecords, flisRecord, fcisRecord, eofRecord];
  const numRecords = allRecords.length;
  const pdbHeaderSize = 78 + numRecords * 8 + 2;
  const totalFileSize = pdbHeaderSize + allRecords.reduce((acc, r) => acc + r.length, 0);

  const fileBuffer = new Uint8Array(totalFileSize);
  const fileView = new DataView(fileBuffer.buffer);

  // Database name (31 bytes max ASCII/safe prefix)
  const safeDbName = encoder
    .encode(doc.title.replace(/[^\x20-\x7E]/g, '_') || 'NovelBook')
    .slice(0, 31);
  fileBuffer.set(safeDbName, 0);

  const palmNow = Math.floor(Date.now() / 1000) + 2082844800;
  fileView.setUint32(36, palmNow, false); // Creation time
  fileView.setUint32(40, palmNow, false); // Modification time
  fileBuffer.set(encoder.encode('BOOKMOBI'), 60);
  fileView.setUint16(76, numRecords, false);

  let runningOffset = pdbHeaderSize;
  for (let r = 0; r < numRecords; r++) {
    fileView.setUint32(78 + r * 8, runningOffset, false);
    fileView.setUint32(78 + r * 8 + 4, r * 2, false); // Unique record ID
    fileBuffer.set(allRecords[r], runningOffset);
    runningOffset += allRecords[r].length;
  }

  return new Blob([fileBuffer], { type: formatSpec.mimeType });
}

/**
 * Generates standalone interactive HTML5 E-Reader file with optional embedded cover
 */
function generateHtmlBlob(doc: NovelDocument, formatSpec: EbookFormatSpec): Blob {
  const tocItems = doc.chapters
    .map((c, idx) => `<li><a href="#chap-${idx + 1}">${escapeXml(c.title)}</a></li>`)
    .join('\n');

  const coverAside = doc.cover?.dataUrl
    ? `<img src="${doc.cover.dataUrl}" alt="${escapeXml(doc.title)}" style="width:100%;border-radius:12px;margin-bottom:16px;box-shadow:0 4px 12px rgba(0,0,0,0.12);" />`
    : '';

  const chaptersMarkup = doc.chapters
    .map((c, idx) => {
      const pTags = c.content
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .map((p) => `<p>${escapeXml(p)}</p>`)
        .join('\n');
      return `<section id="chap-${idx + 1}" class="chapter"><h2>${escapeXml(
        c.title
      )}</h2>${pTags}</section>`;
    })
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeXml(doc.title)} - ${escapeXml(doc.author)}</title>
  <style>
    body { margin: 0; font-family: "Noto Serif SC", "Songti SC", serif; background: #faf8f5; color: #1e293b; display: flex; }
    aside { width: 280px; height: 100vh; position: sticky; top: 0; overflow-y: auto; border-right: 1px solid #e2e8f0; padding: 24px; box-sizing: border-box; background: #f3f0ea; }
    aside h1 { font-size: 18px; margin: 0 0 8px; }
    aside .meta { font-size: 13px; color: #64748b; margin-bottom: 16px; }
    aside ul { list-style: none; padding: 0; margin: 0; }
    aside li a { display: block; padding: 6px 0; color: #334155; text-decoration: none; font-size: 14px; border-bottom: 1px solid #e2e8f0; }
    aside li a:hover { color: #0f172a; font-weight: 600; }
    main { flex: 1; max-width: 760px; margin: 0 auto; padding: 48px 32px; line-height: 1.85; font-size: 18px; }
    .chapter { margin-bottom: 64px; }
    .chapter h2 { border-bottom: 1px solid #cbd5e1; padding-bottom: 12px; margin-bottom: 24px; }
    p { margin: 0 0 14px; text-align: justify; }
  </style>
</head>
<body>
  <aside>
    ${coverAside}
    <h1>${escapeXml(doc.title)}</h1>
    <div class="meta">作者：${escapeXml(doc.author)} · ${doc.totalWords.toLocaleString()} 字</div>
    <ul>${tocItems}</ul>
  </aside>
  <main>${chaptersMarkup}</main>
</body>
</html>`;

  return new Blob([html], { type: formatSpec.mimeType });
}

/**
 * Generates FictionBook 2.0 (.fb2) XML with embedded Base64 cover binary
 */
function generateFb2Blob(doc: NovelDocument, formatSpec: EbookFormatSpec): Blob {
  const sections = doc.chapters
    .map((c) => {
      const paras = c.content
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .map((p) => `      <p>${escapeXml(p)}</p>`)
        .join('\n');
      return `    <section>\n      <title><p>${escapeXml(c.title)}</p></title>\n${paras}\n    </section>`;
    })
    .join('\n');

  const coverBase64 = doc.cover?.dataUrl ? doc.cover.dataUrl.split(',')[1] || '' : '';

  const fb2 = `<?xml version="1.0" encoding="UTF-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
  <description>
    <title-info>
      <genre>prose</genre>
      <author><nickname>${escapeXml(doc.author)}</nickname></author>
      <book-title>${escapeXml(doc.title)}</book-title>
      <annotation><p>${escapeXml(doc.description || '')}</p></annotation>
      ${coverBase64 ? '<coverpage><image l:href="#cover.jpg"/></coverpage>' : ''}
      <lang>${escapeXml(doc.language || 'zh')}</lang>
    </title-info>
  </description>
  <body>
${sections}
  </body>
  ${coverBase64 ? `<binary id="cover.jpg" content-type="image/jpeg">${coverBase64}</binary>` : ''}
</FictionBook>`;

  return new Blob([fb2], { type: formatSpec.mimeType });
}

/**
 * Generates Rich Text Format (.rtf) with Unicode character escapes for Chinese compatibility
 */
function generateRtfBlob(doc: NovelDocument, formatSpec: EbookFormatSpec): Blob {
  const toRtfUnicode = (str: string) => {
    let out = '';
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code === 0x5c || code === 0x7b || code === 0x7d) {
        out += `\\${str[i]}`;
      } else if (code > 127) {
        const signed = code > 32767 ? code - 65536 : code;
        out += `\\u${signed}?`;
      } else {
        out += str[i];
      }
    }
    return out;
  };

  let rtfBody = `{\\rtf1\\ansi\\ansicpg936\\deff0{\\fonttbl{\\f0\\fnil\\fcharset134 SimSun;}}\\viewkind4\\uc1\\pard\\qc\\b\\fs36 ${toRtfUnicode(
    doc.title
  )}\\b0\\fs24\\par\\qc ${toRtfUnicode(`作者：${doc.author}`)}\\par\\pard\\par\n`;

  for (const chap of doc.chapters) {
    rtfBody += `\\pard\\b\\fs28 ${toRtfUnicode(chap.title)}\\b0\\fs24\\par\n`;
    const lines = chap.content.split(/\r?\n/).filter((l) => l.trim().length > 0);
    for (const line of lines) {
      rtfBody += `\\pard\\sa120 ${toRtfUnicode(line)}\\par\n`;
    }
    rtfBody += `\\page\n`;
  }
  rtfBody += '}';

  return new Blob([rtfBody], { type: formatSpec.mimeType });
}

/**
 * Master Converter: Converts a NovelDocument to any target EbookFormatSpec
 */
export async function convertNovelToFormat(
  doc: NovelDocument,
  targetSpec: EbookFormatSpec,
  options: TypographyOptions
): Promise<{ blob: Blob; fileName: string; size: number }> {
  // Re-apply typography rules to chapters before building output
  const updatedChapters: NovelChapter[] = doc.chapters.map((c) => {
    const formatted = formatChapterParagraphs(c.content, options);
    return {
      ...c,
      title: convertChineseScript(c.title, options.chineseConversion),
      content: formatted,
      wordCount: countWords(formatted),
    };
  });

  const normalizedDoc: NovelDocument = {
    ...doc,
    title: convertChineseScript(doc.title, options.chineseConversion),
    author: convertChineseScript(doc.author, options.chineseConversion),
    description: convertChineseScript(doc.description, options.chineseConversion),
    chapters: updatedChapters,
    totalWords: updatedChapters.reduce((s, c) => s + c.wordCount, 0),
  };

  let blob: Blob;

  if (targetSpec.id === 'epub' || targetSpec.containerType === 'epub-zip') {
    blob = await generateEpubBlob(normalizedDoc, options);
  } else if (
    targetSpec.id === 'mobi' ||
    targetSpec.id === 'azw3' ||
    targetSpec.id === 'pdb' ||
    targetSpec.containerType === 'mobi-pdb' ||
    targetSpec.containerType === 'azw3-kf8'
  ) {
    blob = generateMobiOrAzw3Blob(normalizedDoc, targetSpec, options);
  } else if (targetSpec.id === 'html') {
    blob = generateHtmlBlob(normalizedDoc, targetSpec);
  } else if (targetSpec.id === 'fb2') {
    blob = generateFb2Blob(normalizedDoc, targetSpec);
  } else if (targetSpec.id === 'rtf') {
    blob = generateRtfBlob(normalizedDoc, targetSpec);
  } else if (targetSpec.id === 'json' || targetSpec.containerType === 'json-struct') {
    const payload = {
      title: normalizedDoc.title,
      author: normalizedDoc.author,
      language: normalizedDoc.language,
      publisher: normalizedDoc.publisher,
      description: normalizedDoc.description,
      totalWords: normalizedDoc.totalWords,
      chapterCount: normalizedDoc.chapters.length,
      exportedAt: new Date().toISOString(),
      chapters: normalizedDoc.chapters,
    };
    blob = new Blob([JSON.stringify(payload, null, 2)], { type: targetSpec.mimeType });
  } else if (targetSpec.id === 'md') {
    const frontMatter = `---\ntitle: "${normalizedDoc.title}"\nauthor: "${normalizedDoc.author}"\nwords: ${normalizedDoc.totalWords}\n---\n\n# ${normalizedDoc.title}\n\n> 作者：${normalizedDoc.author}\n\n`;
    const toc = options.includeTocPage
      ? `## 目录\n\n${normalizedDoc.chapters.map((c, i) => `${i + 1}. ${c.title}`).join('\n')}\n\n---\n\n`
      : '';
    const body = normalizedDoc.chapters
      .map((c) => `## ${c.title}\n\n${c.content}\n`)
      .join('\n---\n\n');
    blob = new Blob([frontMatter + toc + body], { type: targetSpec.mimeType });
  } else if (targetSpec.customTemplate) {
    const tpl = targetSpec.customTemplate;
    const header = tpl.headerTemplate
      .replace(/\{\{TITLE\}\}/g, normalizedDoc.title)
      .replace(/\{\{AUTHOR\}\}/g, normalizedDoc.author)
      .replace(/\{\{DESCRIPTION\}\}/g, normalizedDoc.description || '')
      .replace(/\{\{CHAPTER_COUNT\}\}/g, String(normalizedDoc.chapters.length))
      .replace(/\{\{TOTAL_WORDS\}\}/g, String(normalizedDoc.totalWords));

    const chaptersStr = normalizedDoc.chapters
      .map((c, idx) =>
        tpl.chapterTemplate
          .replace(/\{\{INDEX\}\}/g, String(idx + 1))
          .replace(/\{\{CHAPTER_TITLE\}\}/g, c.title)
          .replace(/\{\{CHAPTER_CONTENT\}\}/g, c.content)
      )
      .join('');

    const footer = tpl.footerTemplate
      .replace(/\{\{TITLE\}\}/g, normalizedDoc.title)
      .replace(/\{\{AUTHOR\}\}/g, normalizedDoc.author);

    blob = new Blob([header + chaptersStr + footer], { type: targetSpec.mimeType });
  } else {
    // Standard .txt or custom plain text output
    const headerBlock = `《${normalizedDoc.title}》\n作者：${normalizedDoc.author}\n字数：${normalizedDoc.totalWords.toLocaleString()} 字\n${
      normalizedDoc.description ? `简介：${normalizedDoc.description}\n` : ''
    }${'='.repeat(36)}\n\n`;

    const tocBlock = options.includeTocPage
      ? `【目录索引】\n${normalizedDoc.chapters.map((c) => `  · ${c.title}`).join('\n')}\n\n${'='.repeat(
          36
        )}\n\n`
      : '';

    const chaptersText = normalizedDoc.chapters
      .map((c) => `${c.title}\n\n${c.content}`)
      .join('\n\n\n');

    blob = new Blob([headerBlock + tocBlock + chaptersText], { type: targetSpec.mimeType });
  }

  const extWithDot = targetSpec.ext.startsWith('.') ? targetSpec.ext : `.${targetSpec.ext}`;
  const outName = `${normalizedDoc.title}${extWithDot}`;

  return {
    blob,
    fileName: outName,
    size: blob.size,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
