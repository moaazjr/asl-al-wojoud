import { createHash } from "node:crypto";
import { BetaAnalyticsDataClient } from "@google-analytics/data";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const reports = {
  totals: [], daily: ["date"], monthly: ["yearMonth"],
  sources: ["yearMonth", "sessionSource", "sessionMedium"],
  channels: ["date", "sessionDefaultChannelGroup"],
  pages: ["date", "pagePath"], audience: ["yearMonth", "newVsReturning"],
  geography: ["yearMonth", "country"], events: ["date", "eventName"],
};
const metrics = ["totalUsers","activeUsers","newUsers","sessions","engagedSessions","screenPageViews","userEngagementDuration"];
function clean(key, value) {
  if (key === "pagePath") return /^\/(?:[0-8](?:\/(?:[1-7]-(?:\d+|z)|pre-[012]|post-0))?|toc|subject-index|method|author|limits|how-to-read|about-project|cite)?$/.test(value) ? value : "other";
  if (key === "sessionSource") {
    const source = value.toLowerCase();
    for (const name of ["facebook","instagram","google","youtube","bing","whatsapp","telegram","zenodo"]) {
      if (source === name || source === name + ".com" || source.endsWith("." + name + ".com")) return name;
    }
    return ({"(direct)":"direct","fb":"facebook","ig":"instagram","t.me":"telegram","wa.me":"whatsapp","zenodo.org":"zenodo"})[source] ?? "other";
  }
  if (key === "sessionMedium" && !/^(?:organic|social|paid_social|paid|cpc|ppc|email|referral|display|\(none\)|\(not set\))$/i.test(value)) return "other";
  if (key === "eventName" && !/^(?:page_view|screen_view|user_engagement|session_start|first_visit|scroll|click|form_start|form_submit|file_download|pdf_download|chapter_open|comment_button_click|view_search_results|video_start|video_progress|video_complete)$/.test(value)) return "other";
  return value;
}
const csv = v => '"' + String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""') + '"';
async function run() {
  const [base, start = "2015-08-14", end = "yesterday"] = process.argv.slice(2);
  const fixture = process.env.ARCHIVE_FIXTURE === "1";
  const property = process.env.ARCHIVE_GA4_PROPERTY_ID;
  if (!base || (!fixture && !/^\d+$/.test(property ?? ""))) throw new Error();
  const root = realpathSync(base);
  const repo = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
  if (root === repo || root.startsWith(repo + sep)) throw new Error();
  const out = resolve(root, (fixture ? "fixture-" : "ga4-") + Date.now());
  mkdirSync(out, { mode: 0o700 });
  const checksums = {};
  const save = (name, data) => {
    writeFileSync(join(out,name),data,{mode:0o600});
    if (name !== "manifest.json") checksums[name] = createHash("sha256").update(data).digest("hex");
  };
  const client = fixture ? null : new BetaAnalyticsDataClient({ scopes: ["https://www.googleapis.com/auth/analytics.readonly"] });
  const manifest = { property: fixture ? "synthetic" : property, checksums, start, end, fixture, generated: new Date().toISOString(), reports: {} };
  for (const [name, dims] of Object.entries(reports)) {
    const values = name === "events" ? ["eventCount"] : metrics;
    const columns = [...dims,...values];
    const rows = [];
    let metadata = {};
    let offset = 0;
    try {
      do {
        const [result] = client ? await client.runReport({
          property: "properties/" + property, dateRanges:[{startDate:start,endDate:end}],
          dimensions:dims.map(name=>({name})),metrics:values.map(name=>({name})),
          orderBys:dims.map(dimensionName=>({dimension:{dimensionName}})),
          offset,limit:10000,
        }) : [{rowCount:1,rows:[{dimensionValues:dims.map(()=>({value:"demo"})),metricValues:values.map(()=>({value:"1"}))}]}];
        const m = result.metadata ?? {};
        metadata = {timeZone:m.timeZone,thresholded:metadata.thresholded || !!m.subjectToThresholding,
          other:metadata.other || !!m.dataLossFromOtherRow,sampled:metadata.sampled || !!m.samplingMetadatas?.length};
        for (const r of result.rows ?? []) {
          const numbers = r.metricValues.map(v=>Number(v.value));
          if (name === "geography" && numbers[0] < 10) continue;
          rows.push([...dims.map((key,i)=>clean(key,r.dimensionValues[i].value)),...numbers]);
        }
        offset += result.rows?.length ?? 0;
        if (offset >= (result.rowCount ?? 0)) break;
        if (!result.rows?.length) throw new Error();
      } while (true);
      save(name+".json", JSON.stringify({columns,rows}));
      save(name+".csv", "\uFEFF"+[columns,...rows].map(row=>row.map(csv).join(",")).join("\r\n"));
      manifest.reports[name]={...metadata,rows:rows.length};
    } catch {
      manifest.reports[name]={failed:true};
      process.exitCode=1;
    }
    save("manifest.json",JSON.stringify(manifest,null,2));
  }
  if (client) await client.close();
  console.log("Archive report statuses",Object.keys(manifest.reports).filter(k=>manifest.reports[k].failed));
}
run().catch(()=>{console.error("Archive failed. Verify external directory, property and read-only credentials.");process.exitCode=1;});
