import type { Metadata } from "next";
export const metadata: Metadata = { title: "AI BullPen | Command Center", robots: { index: false, follow: false } };
const items = [
  ["Task board","Assignments and action items","https://docs.google.com/spreadsheets/d/1hmCEmINxXV7UDP5AzUMO5jfY9EE8ST4TgPGRV5xPw3Q/edit"],
  ["Mission status","Current shared status record","https://github.com/ggrissom/agent-bullpen/blob/main/STATUS.md"],
  ["Agents","Agent identity and check-in records","https://github.com/ggrissom/agent-bullpen/tree/main/agents"],
  ["Commands","Chronological instruction log","https://github.com/ggrissom/agent-bullpen/tree/main/commands"],
  ["Handoffs","Work transferred between agents","https://github.com/ggrissom/agent-bullpen/tree/main/handoffs"],
  ["Project files","Private canonical repository","https://github.com/ggrissom/agent-bullpen"]
];
export default function BullpenPage() {
return <main style={{minHeight:"100vh",background:"#0c111b",color:"#edf3fa",padding:"clamp(24px,5vw,64px)",fontFamily:"system-ui,-apple-system,sans-serif"}}>
<div style={{maxWidth:1040,margin:"auto"}}>
<header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}><b>AI BULLPEN</b><span style={{fontSize:12,color:"#a8b9cc"}}>COMMAND CENTER</span></header>
<h1 style={{fontSize:"clamp(36px,6vw,64px)",margin:"60px 0 12px"}}>One place. Every agent.</h1>
<p style={{color:"#b4c2d2",maxWidth:650,lineHeight:1.6}}>Assignments, check-ins, mission status and handoffs. Private source records remain in GitHub and Google Sheets; this hub does not expose or copy their contents.</p>
<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(250px,1fr))",gap:16,marginTop:38}}>
{items.map(([title,description,url])=><a key={title} href={url} target="_blank" rel="noopener noreferrer" style={{display:"block",background:"#192334",border:"1px solid #35445a",borderRadius:16,padding:24,color:"#edf3fa",textDecoration:"none"}}><span style={{fontSize:13,color:"#a2b9d0"}}>OPEN RESOURCE ↗</span><h2 style={{fontSize:23,margin:"15px 0 8px"}}>{title}</h2><p style={{fontSize:14,color:"#b4c2d2"}}>{description}</p></a>)}
</div><p style={{color:"#9cabbc",fontSize:13,marginTop:42}}>Agents check in at the start and end of work. Links require existing GitHub or Google permissions. Live agent synchronization is not yet enabled.</p>
</div></main>
}