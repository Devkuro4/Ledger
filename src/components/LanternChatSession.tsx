import React, {createContext, useContext, useEffect, useRef, useState} from 'react';
export type LanternTurn = {question: string; answer: string};
function useSessionState() {
  const [question,Q]=useState(''),[turns,T]=useState<LanternTurn[]>([]),[consent,C]=useState(false),[persist,P]=useState(false),[busy,B]=useState(false),[status,S]=useState('');
  const lock=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
  return {question,Q,turns,T,consent,C,persist,P,busy,B,status,S,lock,alive};
}
const ChatSession=createContext<ReturnType<typeof useSessionState>|null>(null);
export function LanternChatProvider({children}:{children:React.ReactNode}) {
  const session=useSessionState();
  return <ChatSession.Provider value={session}>{children}</ChatSession.Provider>;
}
export function useLanternChatSession(){
  const shared=useContext(ChatSession);
  if(!shared) throw Error('Lantern chat requires a workspace session.');
  return shared;
}
