import React from 'react';
import './coach-message.css';
// Limited Markdown rendering; all content is escaped by React, never injected as HTML.
function inline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\n]+\*)/g).map((part,i)=>{
    if (/^(\*\*[^*]+\*\*|__[^_]+__)$/.test(part)) return <strong key={i}>{part.slice(2,-2)}</strong>;
    if (/^`[^`]+`$/.test(part)) return <code key={i}>{part.slice(1,-1)}</code>;
    if (/^\*[^*]+\*$/.test(part)) return <em key={i}>{part.slice(1,-1)}</em>;
    return part;
  });
}
export function CoachMessage({text}:{text:string}){
 const lines=text.replace(/\r\n/g,'\n').split('\n'), blocks:React.ReactNode[]=[];
 for(let i=0;i<lines.length;){
  const line=lines[i];if(!line.trim()){i++;continue;}
  const list=/^\s*([-*+] |\d+\. )/.exec(line);
  if(list){const ordered=/\d/.test(list[1]),start=i,items:React.ReactNode[]=[];
   while(i<lines.length){const m=/^\s*([-*+] |\d+\. )(.*)$/.exec(lines[i]);if(!m||/\d/.test(m[1])!==ordered)break;items.push(<li key={i}>{inline(m[2])}</li>);i++;}
   blocks.push(ordered?<ol key={start}>{items}</ol>:<ul key={start}>{items}</ul>);continue;
  }
  const heading=/^\s*#{1,6}\s+(.+)$/.exec(line);
  blocks.push(heading?<div className="coach-message-heading" key={i}>{inline(heading[1])}</div>:<p key={i}>{inline(line)}</p>);i++;
 }
 return <div className="coach-message">{blocks}</div>;
}
