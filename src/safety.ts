export const recoverySteps=['Review recent execution evidence','Identify a rule or process to improve','Revisit personal limits','Decide whether to continue or rest'];
export function csvCell(v:unknown){let s=String(v??'');if(/^[\s]*[=+\-@\t\r]/.test(s)&&typeof v!=='number')s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
