"use strict";
// ---------------------------------------------------------------------------
// One category per job, from a fixed list, so the sheet can be filtered by it.
//
// The job title decides first (English, Latvian and Russian keywords: a
// "Sales Manager" is Sales, not Management; an "IT Project Manager" is IT).
// If the title says nothing useful, the site's own category is used (cv.lv
// and cvmarket.lv give several, ss.lv gives a profession such as "Cook").
// Only if neither helps does a job become "Other".
// ---------------------------------------------------------------------------

const CATEGORIES = [
  "IT & software",
  "Customer service & support",
  "Sales & business development",
  "Marketing, PR & media",
  "Design & creative",
  "Finance & accounting",
  "Banking & insurance",
  "Administration & office",
  "HR & recruitment",
  "Legal",
  "Management",
  "Engineering & technical",
  "Skilled trades & repair",
  "Construction & real estate",
  "Manufacturing & production",
  "Logistics, warehouse & transport",
  "Seafaring & maritime",
  "Retail & shop",
  "Hospitality, tourism & catering",
  "Healthcare & pharmacy",
  "Education & childcare",
  "Beauty & wellness",
  "Cleaning & maintenance",
  "Security",
  "Public sector",
  "Energy & utilities",
  "Agriculture & forestry",
  "Science & research",
  "Translation & languages",
  "Other",
];

// Ordered: the first rule that matches the title wins, so specific rules come
// before broad ones. Latvian stems cover the -s/-e/-a/-ja/-ce gender endings.
const TITLE_RULES = [
  ["Translation & languages", /translat|interpret|localiz|tulk|tulkotāj|переводч/i],
  ["Seafaring & maritime", /seafar|seaman|seamen|\bvessel|\bdeck\b|deckhand|\bmaster mariner|\bcadet\b|jūrniek|jūrnie|matroz|stūrman|nirēj|\bdiver\b|kapteinis|kuģ\w* (mehāni|elektri|pavār)|boatswain|bocman|моряк|матрос|штурман/i],
  ["Customer service & support", /customer (service|support|success|care|experience|operations)|client (support|service|care|success)|support (agent|specialist|representative|consultant)|help ?desk|service desk|call cent|contact cent|player support|\bCX\b|klientu (apkalpo|atbalst|serviss|konsultant|pieredz)|zvanu cent|kontaktcent|operatorkomand|телефонн|служб\w* поддержк|оператор колл/i],
  ["IT & software", /develop|programm|software|\bengineer\b.*\b(data|cloud|devops|platform|software|backend|frontend|full.?stack|qa|test|ml|ai|security|site reliab|network|java|python|\.net)|\b(data|cloud|devops|platform|backend|frontend|full.?stack|qa|test automation|ml|machine learning|ai|security|network|sre|java|python|\.net|php|react|node|sap|salesforce|dynamics|oracle|erp|crm|bi|power bi|tableau|sql|it)\b.*\b(engineer|developer|consultant|architect|analyst|specialist|administrator|manager|lead|expert|tester|scientist|owner)\b|data scien|data analy|data engineer|scrum master|product owner|site reliability|\bSRE\b|devops|ux|ui\/|tester|\bQA\b|sysadmin|system administrator|it support|it speciālist|programmētāj|izstrādātāj|sistēmu (administr|analīti|inženier)|testētāj|datu (analīti|inženier|zinātn)|informācijas tehnolo|kiberdroš|IT nodaļ|програмист|разработчик|тестировщ|системн\w* администр/i],
  ["HR & recruitment", /\bHR\b|human resource|recruit|talent acq|people (partner|operations)|payroll|personāl\w* (speciāl|vadītāj|atlas|daļ)|personāla|darba samaksas|algu (grāmatv|speciāl)|кадр|рекрутер|подбор персонал/i],
  // "Account executive" is sales, not accounting.
  ["Sales & business development", /account (executive|manager|director|lead)|key account|relationship manager|\b(AE|SDR|BDR)\b/i],
  ["Management", /\b(CTO|CEO|COO|CMO|CPO|CFO|chief \w+ officer|vice president|\bVP\b)/],
  ["Finance & accounting", /account|bookkeep|finance|financial|controller|audit|tax\b|treasur|\bCFO\b|grāmatv|finans|nodokļ|revident|auditor|ekonomist|budžet|kontrolier|бухгалт|финанс|аудит|экономист/i],
  ["Banking & insurance", /bank|insurance|underwrit|credit (analyst|specialist|risk)|\bAML\b|\bKYC\b|compliance|apdrošin|kredīt|līzing|банк|страхов/i],
  ["Legal", /legal|lawyer|attorney|paralegal|jurist|juridisk|advokāt|notār|tiesneš|юрист|адвокат/i],
  ["Marketing, PR & media", /marketing|event|pasākum|мероприят|\bSEO\b|\bGEO\b|\bSEM\b|\bPPC\b|social media|content (manager|creator|writer|specialist)|copywrit|communication|\bPR\b|public relations|brand|journalis|editor|media|video|photograph|influenc|mārketing|satura (veidotāj|speciāl)|komunikāc|sabiedrisk\w* attiec|žurnālist|redaktor|reklām|маркет|контент|журналист|реклам/i],
  ["Design & creative", /design|graphic|illustrat|animator|motion|art director|creative|dizainer|dizain|mākslinie|grafisk|дизайн/i],
  ["Sales & business development", /\bsales\b|sales (manager|representative|executive|specialist|consultant|agent)|business develop|account (manager|executive)|key account|\bBDR\b|\bSDR\b|commercial (manager|director)|telesales|pārdošan|tirdzniecības (pārstāv|vadītāj|aģent)|komercdirekt|klientu (vadītāj|menedžer)|biznesa attīst|продаж|менеджер по продаж|торговый представ/i],
  ["Retail & shop", /shop assistant|sales assistant|store (manager|assistant|associate)|cashier|retail|merchandis|shelf|pārdevēj|kasier|veikal|zāles darbinie|preču izvietot|tirdzniecības zāl|продав|кассир|магазин/i],
  ["Hospitality, tourism & catering", /food (&|and) beverage|\bF&B\b|\bcook\b|chef|kitchen|waiter|waitress|bartender|barman|barista|hotel|hostess|maid|chambermaid|tour guide|\bguide\b|game presenter|istaben|gid[su]?\b|gidu|spēļu prezent|receptionist.*hotel|housekeep|dishwash|restaurant|catering|tour (guide|operator)|travel|croupier|casino|pavār|viesmīl|bārmen|bārist|virtuv|trauku mazgāt|viesnīc|restorān|ēdināšan|konditor|maiznie|tūrism|ceļojum|krupj|kazino|повар|официант|бармен|гостиниц|кухн/i],
  ["Healthcare & pharmacy", /doctor|physician|nurse|medical|medic\b|clinic|dentist|dental|pharmac|physio|therap|caregiver|care worker|radiolog|laborator.*(clinic|medical)|ārst|māsa|medicīn|zobārst|farmaceit|aptiek|fizioterap|aprūpētāj|sociālais darbin|veselības|врач|медсестр|фармацевт|аптек|сиделк/i],
  ["Education & childcare", /teacher|tutor|lecturer|professor|educat|trainer|coach|nanny|childcare|kindergarten|au pair|skolotāj|pedagog|audzinātāj|aukl|pasniedzēj|lektor|treneris|mācību|bērnudārz|pirmsskol|учител|преподав|воспитат|няня|тренер/i],
  ["Beauty & wellness", /hairdress|barber|stylist|beautician|cosmetolog|manicur|pedicur|nail|massage|masseur|spa\b|fitness instruct|frizier|manikīr|pedikīr|kosmetolog|masier|skaistumkopš|vizāžist|парикмах|маникюр|косметолог|массаж/i],
  ["Cleaning & maintenance", /clean|janitor|caretaker|housekeeper|facility (manager|technician|maintenance)|maintenance (worker|technician)|apkopēj|apkopējs|uzkopēj|tīrīšan|sētniek|dežurant|namu pārzin|ēku (apsaimniek|uzturē)|уборщ|дворник|клининг/i],
  ["Security", /security (guard|officer|agent)|\bguard\b|apsarg|apsardz|drošības (dienest|darbin)|охран/i],
  ["Logistics, warehouse & transport", /logist|warehouse|forklift|picker|packer|order pick|supply chain|procurement|purchas|buyer|dispatch|freight|forwarding|courier|delivery|driver|chauffeur|truck|\bCE\b|transport|noliktav|komplektētāj|krāvēj|iekrāvēj|loģist|ekspedīt|piegād|kurjer|autovadītāj|šofer|vadītājs \w? ?kategorij|dispečer|iepirkum|sagād|kravu|pārvadāj|склад|водител|логист|экспедит|курьер|закуп|грузчик/i],
  ["Skilled trades & repair", /electrician|welder|mechanic|plumber|locksmith|carpenter|joiner|painter|fitter|turner|machinist|\bCNC\b|technician|repair|service engineer|tinsmith|elektriķ|metinātāj|mehāniķ|atslēdznie|santehniķ|galdniek|namdar|krāsotāj|virpotāj|frēzētāj|automehāni|autoservis|tehniķ|remont|skārdniek|montier|электрик|сварщик|механик|сантехник|слесар|маляр|плотник|токар/i],
  ["Construction & real estate", /construction|builder|bricklay|site manager|foreman|civil engineer|structural|architect\b|surveyor|real estate|property manager|estate agent|būvniec|būvdarb|celtniek|būvstrādniek|mūrniek|betonētāj|būvinženier|tāmētāj|tāmju|estimat|arhitekt|nekustam|būvuzrauг|būvuzraug|projektētāj|строител|прораб|недвижим|архитект/i],
  ["Manufacturing & production", /production|manufactur|operator|assembl|factory|machine operator|quality (control|inspector)|packag|ražošan|operator|montētāj|fasētāj|saiņotāj|iepakotāj|šuvēj|miesniek|gaļas|butcher|kvalitātes kontrol|rūpnīc|cehs|производств|оператор|сборщик|упаковщ|швея/i],
  ["Energy & utilities", /energy|power plant|solar|wind (farm|turbine)|utilit|electric grid|enerģ|siltumapgād|ūdensapgād|saules (paneļ|parku)|энергет/i],
  ["Agriculture & forestry", /farm|agricult|agronom|forestry|forest|tractor|harvest|veterinar|lauksaimn|agronom|mežsaimn|mežstrād|traktorist|zemnieku|veterinār|ферм|сельск|тракторист|агроном/i],
  ["Science & research", /research|scientist|chemist|biolog|laboratory|lab (technician|assistant)|pētniek|zinātn|ķīmiķ|biolog|laborant|laboratorij|исследоват|лаборант|химик/i],
  ["Public sector", /ministry|municipal|government|state (agency|revenue)|public (sector|administration)|ministrij|pašvaldīb|valsts (ieņēmumu|aģentūr|kanceleja|policij|dienest)|dome\b|policist|robežsarg|ugunsdzēs|государств|муниципал/i],
  ["Administration & office", /administrat|office (manager|assistant|administrator)|secretary|receptionist|assistant|clerk|data entry|document|archiv|front desk|administrator|sekretār|asistent|biroja|lietved|dokument|arhīv|referent|reģistratūr|recepcij|администрат|секретар|делопроизвод|ассистент/i],
  ["Engineering & technical", /engineer|engineering|technical|technolog|designer.*(mechanical|electrical)|inženier|tehnisk|tehnolog|konstruktor|projektu inženier|инженер|технолог|конструктор/i],
  ["Management", /\bdirector\b|\bhead of\b|\bCEO\b|\bCOO\b|managing|general manager|manager|team lead|supervisor|vadītāj|direktor|valdes|menedžer|vadības|руководит|директор|начальник|менеджер/i],
];

// Site categories → our list (first match wins; used when the title is unclear).
const SOURCE_RULES = [
  ["IT & software", /information technology|\bIT\b|programm|software/i],
  ["Customer service & support", /customer service|apkalpošana|technical support|call cent/i],
  ["Finance & accounting", /finance|accounting|bookkeeper|economist/i],
  ["Banking & insurance", /bank|insurance/i],
  ["HR & recruitment", /human resources|personnel/i],
  ["Legal", /legal|law/i],
  ["Marketing, PR & media", /marketing|advertising|media|PR\b/i],
  ["Design & creative", /design|culture|entertainment|art/i],
  ["Sales & business development", /\bsales\b|agent|broker/i],
  ["Retail & shop", /retail|trade|cashier|seller/i],
  ["Hospitality, tourism & catering", /tourism|hotel|catering|waiter|cook|barman|bartender|chef|confectioner|baker|croupier|animator/i],
  ["Healthcare & pharmacy", /health|pharmac|medic|doctor|nurse|social care/i],
  ["Education & childcare", /education|teacher|educator|nanny|trainer|coach/i],
  ["Beauty & wellness", /hairdress|cosmetic|manicur|massag|beauty/i],
  ["Cleaning & maintenance", /clean|janitor|caretaker|attendant/i],
  ["Security", /security|guard|defence|rescue/i],
  ["Seafaring & maritime", /seam[ae]n|sailor|maritime/i],
  ["Logistics, warehouse & transport", /logist|transport|warehouse|driver|courier|forwarding|dispatcher|loader|storekeeper/i],
  ["Skilled trades & repair", /electrician|welder|mechanic|plumber|locksmith|carpenter|painter|fitter|turner|repair|tinman|technician/i],
  ["Construction & real estate", /construction|real estate|builder|bricklayer|concreter|architect/i],
  ["Manufacturing & production", /production|manufactur|assembler|operator|packer|sewer|seamstress|quality|butcher|\bworker\b/i],
  ["Translation & languages", /interpret|intrepret|translat/i],
  ["Engineering & technical", /engineer|electronics|telecom|mechanics|technical/i],
  ["Energy & utilities", /energ|electricity/i],
  ["Agriculture & forestry", /agricult|forest|environment|breeder|tractor/i],
  ["Science & research", /science|research/i],
  ["Public sector", /public|state|government/i],
  ["Administration & office", /administrat|office|clerk|secretary|assistant/i],
  ["Management", /management|manager|director|organisation/i],
];

function categorize(title, sourceCategory) {
  const t = String(title || "");
  for (const [cat, re] of TITLE_RULES) if (re.test(t)) return cat;
  const s = String(sourceCategory || "");
  // Site categories come as "A, B": the first specific one that maps wins;
  // broad ones ("Services", "Management", "Other") only if nothing else does.
  const parts = s.split(/,\s*/).filter(Boolean);
  const broad = (p) => /^(apkalpošana|services?|management|other|cits)$/i.test(p.trim());
  for (const part of [...parts.filter((p) => !broad(p)), ...parts.filter(broad)]) {
    for (const [cat, re] of SOURCE_RULES) if (re.test(part)) return cat;
  }
  return "Other";
}

module.exports = { categorize, CATEGORIES };
