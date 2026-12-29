function approved() {
  const values:Record<string,string> = {};
  try {
    const list=JSON.parse(process.env.NEXT_PUBLIC_APPROVED_SEARCH_TERMS || "{}");
    for (const [id,label] of Object.entries(list)) {
      if (/^q[0-9]{1,6}$/.test(id) && typeof label==="string" && label.trim() && label.length<=80) values[id]=label.trim();
    }
  } catch { return {}; }
  return values;
}
export const terms:Record<string,string> = approved();
export function termCode(value:string) {
  return Object.keys(terms).find(key=>terms[key]===value.trim()) ?? "other";
}
