import { EbookFormatSpec } from '../types/ebook';

export const CORE_FORMATS: EbookFormatSpec[] = [
  {
    id: 'txt',
    ext: '.txt',
    name: 'TXT 纯文本小说',
    category: 'core',
    mimeType: 'text/plain;charset=utf-8',
    description: '通用纯文本小说格式，支持智能章节正则切分、段首双全角空格缩进与 UTF-8/GB18030 编码自动识别。',
    deviceSupport: '全平台阅读器 / 手机 / 电纸书 / MP4',
    containerType: 'text',
    supportsChapters: true,
    supportsMetadata: false,
    supportsStyling: false,
  },
  {
    id: 'epub',
    ext: '.epub',
    name: 'EPUB 开放电子书',
    category: 'core',
    mimeType: 'application/epub+zip',
    description: '国际工业标准电子书容器，内置 NCX/OPF 章节导航目录、独立 XHTML 章节与中文排版 CSS 样式表。',
    deviceSupport: 'Apple Books / 掌阅 / 微信读书 / 新版 Send-to-Kindle / Kobo',
    containerType: 'epub-zip',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: true,
  },
  {
    id: 'mobi',
    ext: '.mobi',
    name: 'MOBI 移动口袋书',
    category: 'core',
    mimeType: 'application/x-mobipocket-ebook',
    description: '基于 PalmDOC 二进制容器与 EXTH 元数据记录的经典电纸书格式，兼容旧款 Kindle 与经典移动阅读软件。',
    deviceSupport: 'Kindle Paperwhite / Oasis / KOReader / AlReader',
    containerType: 'mobi-pdb',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: true,
  },
  {
    id: 'azw3',
    ext: '.azw3',
    name: 'AZW3 亚马逊 KF8',
    category: 'core',
    mimeType: 'application/vnd.amazon.mobi8-ebook',
    description: 'Amazon Kindle Format 8 (KF8) 增强电子书格式，支持完整 CSS3 排版属性、自定义字体与精细目录索引。',
    deviceSupport: 'Kindle 全系列设备 / Calibre / Kindle Desktop',
    containerType: 'azw3-kf8',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: true,
  },
];

export const COMMON_ADDABLE_FORMATS: EbookFormatSpec[] = [
  {
    id: 'md',
    ext: '.md',
    name: 'Markdown 章节文稿',
    category: 'preset',
    mimeType: 'text/markdown;charset=utf-8',
    description: '采用 H1/H2 标题层级与 YAML Frontmatter 元数据，适合 Obsidian、Notion 与静态网文站点发布。',
    deviceSupport: 'Obsidian / Typora / Notion / VS Code',
    containerType: 'text',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: false,
  },
  {
    id: 'html',
    ext: '.html',
    name: 'HTML5 独立网页阅读器',
    category: 'preset',
    mimeType: 'text/html;charset=utf-8',
    description: '生成单文件离线阅读网页，内置侧边目录跳转、护眼纸张主题与字号调节。',
    deviceSupport: '所有现代浏览器 (Chrome / Safari / Edge)',
    containerType: 'xml-html',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: true,
  },
  {
    id: 'fb2',
    ext: '.fb2',
    name: 'FictionBook 2.0 (FB2)',
    category: 'preset',
    mimeType: 'application/x-fictionbook+xml',
    description: '基于 XML 的结构化小说归档格式，完整保留作者、简介、分卷与段落语义标签。',
    deviceSupport: 'FBReader / CoolReader / PocketBook / KOReader',
    containerType: 'xml-html',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: false,
  },
  {
    id: 'rtf',
    ext: '.rtf',
    name: 'RTF 富文本文档',
    category: 'preset',
    mimeType: 'application/rtf',
    description: '跨平台富文本格式，保留中文字体字号、首行缩进与章节分页符，可直接用 Word 打开编辑。',
    deviceSupport: 'Microsoft Word / WPS / Pages / 写字板',
    containerType: 'text',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: true,
  },
  {
    id: 'pdb',
    ext: '.pdb',
    name: 'PalmDOC (.pdb)',
    category: 'preset',
    mimeType: 'application/vnd.palm',
    description: '经典掌上电脑 Palm OS 电子书数据库格式，按 4096 字节分块存储小说正文。',
    deviceSupport: 'Palm 阅读器 / 复古手持设备 / Calibre',
    containerType: 'mobi-pdb',
    supportsChapters: false,
    supportsMetadata: true,
    supportsStyling: false,
  },
  {
    id: 'umd',
    ext: '.umd',
    name: 'UMD 手机电子书',
    category: 'preset',
    mimeType: 'application/octet-stream',
    description: '经典塞班与功能机时代流行的压缩章节小说格式，带章节偏移索引块。',
    deviceSupport: '百阅 / 熊猫看书 / 多看 / 怀旧阅读器',
    containerType: 'custom-template',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: false,
    customTemplate: {
      headerTemplate: '#UMD-BOOK-V1\nTitle: {{TITLE}}\nAuthor: {{AUTHOR}}\nChapters: {{CHAPTER_COUNT}}\n\n',
      chapterTemplate: '=== [Chapter {{INDEX}}] {{CHAPTER_TITLE}} ===\n{{CHAPTER_CONTENT}}\n\n',
      footerTemplate: '#UMD-EOF',
    },
  },
  {
    id: 'json',
    ext: '.json',
    name: 'JSON 结构化书源数据包',
    category: 'preset',
    mimeType: 'application/json;charset=utf-8',
    description: '将整本小说的书名、作者、字数统计与分章数组序列化为标准 JSON，便于二次开发或导入数据库。',
    deviceSupport: 'Web 阅读器后端 / 书源解析器 / 数据库导入',
    containerType: 'json-struct',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: false,
  },
  {
    id: 'tex',
    ext: '.tex',
    name: 'LaTeX 中文排版源码',
    category: 'preset',
    mimeType: 'application/x-tex;charset=utf-8',
    description: '生成基于 ctexbook 文档类的 LaTeX 书籍排版代码，适合编译高质量印刷级 PDF。',
    deviceSupport: 'TeX Live / Overleaf / XeLaTeX',
    containerType: 'custom-template',
    supportsChapters: true,
    supportsMetadata: true,
    supportsStyling: true,
    customTemplate: {
      headerTemplate: '\\documentclass[UTF8,twoside,openany]{ctexbook}\n\\title{{{TITLE}}}\n\\author{{{AUTHOR}}}\n\\begin{document}\n\\maketitle\n\\tableofcontents\n\n',
      chapterTemplate: '\\chapter{{{CHAPTER_TITLE}}}\n{{CHAPTER_CONTENT}}\n\n',
      footerTemplate: '\\end{document}\n',
    },
  },
];

export const SAMPLE_NOVELS = [
  {
    title: '天工星海录',
    author: '沈墨白',
    sourceFormat: 'txt',
    description: '大明万历年间，钦天监观星台意外捕获天外陨铁，开启了一段机关术与星际航行交织的东方科幻传奇。',
    rawContent: `书名：天工星海录
作者：沈墨白
简介：大明万历年间，钦天监观星台意外捕获天外陨铁，开启了一段机关术与星际航行交织的东方科幻传奇。

第一章 观星台的异动
　　万历二十三年秋，京师连降三日细雨。钦天监位于皇城东南隅的观星台上，青铜浑仪表面凝结着一层细密的水珠。
　　年轻的灵台郎陆星河披着一件半旧的玄色油布斗篷，手里提着一盏防风琉璃灯，沿着湿滑的石阶缓步而上。今夜本是翼宿值日，按常理阴雨遮蔽天象，无需彻夜驻守，但浑仪底部的磁石罗盘自戌时起便嗡鸣不止。
　　“奇怪，地磁怎会偏转三度有余？”陆星河蹲下身，取出一枚精巧的黄铜游标尺，借着昏黄的灯光仔细核对刻度。
　　就在此时，云层深处忽然掠过一道幽蓝色的弧光，没有雷鸣，却让整座观星台的青铜器皿同时发出了清越的共鸣声。

第二章 璇玑铁卷
　　次日清晨，顺天府郊外的芦沟桥畔，渔夫在永定河浅滩捞起了一块通体呈六棱柱状的墨色玄铁。此铁入水不沉，触手微温，表面更蚀刻着从未见过的螺旋状算学纹路。
　　陆星河奉钦天监监正之命前往查验。当他将随身携带的鲁班寸矩贴近玄铁表面时，那些微缩的凹槽竟然像活过来一般，依次亮起了微弱的琥珀色光点。
　　“这不是凡间炉火能锻造出的器物，”随行的老工匠徐三爷倒吸一口凉气，“你看这接缝，莫说刀刃，便是水银也渗不进去分毫。”
　　陆星河取出炭笔与宣纸，将玄铁第一层显露出的十二组二进制爻象拓印下来。他隐隐觉得，《天工开物》中未曾记载的另一扇大门，正在缓缓推开。

第三章 归墟航线图
　　一连七个昼夜，陆星河将自己关在观星台地下的水运仪象室中。借由水力驱动的齿轮差分机日夜不停地推演，十二组爻象终于被还原为一幅立体的球面星图。
　　星图的中心并非紫微垣，而是距离太阳系四十光年外的一颗红矮星。更令他震惊的是，星图边缘用古篆与几何符号标注着一条途经月球背面的跃迁航道。
　　“原来千年前的《山海经》所载‘归墟’，并非大海深谷，而是引力折叠之所。”陆星河合上算筹，望向窗外渐白的天色，提笔在卷宗扉页写下了第一行批注。`,
  },
  {
    title: '江南烟雨录：旧书坊之谜',
    author: '苏晚晴',
    sourceFormat: 'epub',
    description: '苏州平江路深巷里的一家百年古籍修复坊，因一册缺失尾页的宋版孤本，卷入了一场横跨三代藏书家的寻踪故事。',
    rawContent: `书名：江南烟雨录：旧书坊之谜
作者：苏晚晴
简介：苏州平江路深巷里的一家百年古籍修复坊，因一册缺失尾页的宋版孤本，卷入了一场横跨三代藏书家的寻踪故事。

第1章 平江路的叩门声
　　梅雨时节的苏州，空气里总是弥漫着潮湿的青苔味与淡淡的樟木香。平江路尽头的“枕书阁”还没有卸下门板，铜环便被人轻轻叩响了三下。
　　正在案前调配小麦淀粉浆糊的林知夏抬起头，用干净的竹刀刮去指尖余留的浆水，走上前拔开了木栓。
　　门外站着一位撑着竹骨油纸伞的老先生，怀里紧紧护着一只用暗紫色绸布包裹的楠木书匣。
　　“请问，沈老先生留下的‘金镶玉’装帧绝技，如今是由姑娘接手吗？”老先生声音沙哑，目光却格外清亮。

第2章 夹层中的宣和藏印
　　木匣打开的瞬间，一股幽微的古墨松烟香散逸开来。那是一部半残的《吴郡图经续记》，书叶边缘已被虫蛀得如同秋日残荷，但纸张纤维依旧坚韧。
　　林知夏戴上白棉手套，用镊子小心翼翼地揭开第三卷末尾粘连的衬纸。在透光桌的柔和冷光照射下，两层宣纸夹缝间赫然显现出一枚半透明的水印暗记。
　　“这并非寻常坊刻本，”林知夏屏住呼吸，拿过十倍放大镜，“纸背暗藏经纬坐标，倒像是前人特意留在书脊里的藏书楼密匙。”

第3章 沧浪亭夜访
　　按照水印暗记拼合出的方位，林知夏在暮色四合时分来到了沧浪亭畔的旧藏书楼遗址。雨声淅沥，假山石洞下的石碑早已被岁月磨平了字迹，唯独底座一侧的三枚太湖石榫头尚可转动。
　　当她按照《图经》页码的奇偶顺序依次推入石榫，幽暗的石壁后传来了沉闷的机括转动声。一册封存了百年的手绘《江南书舶录》完好无损地静卧在石龛之中。`,
  },
];
