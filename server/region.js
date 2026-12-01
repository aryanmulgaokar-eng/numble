// Country-code → broad region mapping (Cloudflare cf-ipcountry header on Render).
const NA = new Set(['US','CA','MX','GT','BZ','HN','SV','NI','CR','PA','CU','JM','HT','DO','TT','BB','LC','VC','GD','AG','DM','KN','BS','PR','VI','VG','AW','CW','SX']);
const EU = new Set(['GB','DE','FR','IT','ES','PT','NL','BE','AT','CH','SE','NO','DK','FI','PL','CZ','HU','RO','BG','HR','SI','SK','EE','LV','LT','GR','RS','BA','ME','MK','AL','XK','IE','IS','MT','CY','LU','LI','MC','SM','VA','AD','UA','BY','MD','GE','AM','AZ','RU','TR']);
const AS = new Set(['CN','JP','KR','IN','ID','TH','MY','SG','PH','VN','BD','PK','LK','NP','MM','KH','LA','MN','TW','HK','MO','IL','SA','AE','QA','KW','BH','OM','JO','LB','IQ','IR','AF','UZ','KZ','TM','TJ','KG']);
const OC = new Set(['AU','NZ','FJ','PG','WS','VU','SB','TO','WF','NC','CK','NU','TV','KI','MH','FM','PW','GU','MP']);
const SA = new Set(['BR','AR','CO','CL','PE','VE','EC','BO','PY','UY','GY','SR','GF']);
const AF = new Set(['NG','ZA','EG','KE','GH','TZ','ET','UG','DZ','MA','MZ','CM','CI','MG','AO','SN','NE','ML','ZM','ZW','MW','SS','RW','SD','SO','LY','TN','SZ','ER','DJ','GM','GN','GW','LR','SL','BJ','BF','CF','TD','CG','CD','GA','GQ','CV','ST','MR','MU','SC']);

function countryToRegion(cc) {
  if (!cc || cc === 'XX' || cc === 'T1') return null;
  if (NA.has(cc)) return 'NA';
  if (EU.has(cc)) return 'EU';
  if (AS.has(cc)) return 'AS';
  if (OC.has(cc)) return 'OC';
  if (SA.has(cc)) return 'SA';
  if (AF.has(cc)) return 'AF';
  return null;
}

function regionFromHeaders(headers) {
  return countryToRegion(headers['cf-ipcountry'] || headers['x-country-code']);
}

module.exports = { regionFromHeaders };
