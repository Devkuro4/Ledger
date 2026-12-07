import React, {createContext, useContext, useEffect, useRef, useState} from 'react';
import type {ChatPlan} from '../chat-plan';
export type LanternTurn = {question: string; answer: string; plan?: ChatPlan};
function useSessionState() {
  const [question,Q]=useState(''),[turns,T]=useState<LanternTurn[]>([]),[consent,C]=useState(false),[persist,P]=useState(false),[busy,B]=useState(false),[status,S]=useState('');
  const [draft,setDraft]=useState<ChatPlan|null>(null);
  const lock=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
  return {draft,setDraft,question,Q,turns,T,consent,C,persist,P,busy,B,status,S,lock,alive};
}
const ChatSession=createContext<(ReturnType<typeof useSessionState>&{onOpenCommit:()=>void})|null>(null);
export function LanternChatProvider({children,onOpenCommit}:{children:React.ReactNode;onOpenCommit:()=>void}) {
  const session=useSessionState();
  return <ChatSession.Provider value={{...session,onOpenCommit}}>{children}</ChatSession.Provider>;
}
export function useLanternChatSession(){
  const shared=useContext(ChatSession);
  if(!shared) throw Error('Lantern chat requires a workspace session.');
  return shared;
}
