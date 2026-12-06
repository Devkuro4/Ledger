import {useEffect,useRef,useState} from 'react';
type RecognitionResult={results:ArrayLike<ArrayLike<{transcript:string}>>};
type Recognition={lang:string;interimResults:boolean;continuous:boolean;onresult:((e:RecognitionResult)=>void)|null;onerror:(()=>void)|null;onend:(()=>void)|null;start:()=>void;abort:()=>void};
type VoiceWindow=Window & {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
export function useLanternVoice(onTranscript:(text:string)=>void,onStatus:(text:string)=>void){
  const [listening,setListening]=useState(false),[speaking,setSpeaking]=useState(false);
  const rec=useRef<Recognition|null>(null),utterance=useRef<SpeechSynthesisUtterance|null>(null);
  const browser=typeof window!=='undefined'?window as VoiceWindow:undefined;
  const RecognitionClass=browser?.SpeechRecognition??browser?.webkitSpeechRecognition;
  const speechAvailable=Boolean(browser&&'speechSynthesis' in browser&&typeof SpeechSynthesisUtterance!=='undefined');
  function stopSpeech(){if(utterance.current){utterance.current.onend=null;utterance.current.onerror=null;window.speechSynthesis.cancel();utterance.current=null;}setSpeaking(false);}
  function stopMic(){const current=rec.current;if(current){current.onresult=current.onerror=current.onend=null;try{current.abort();}catch{}rec.current=null;}setListening(false);}
  useEffect(()=>()=>{const current=rec.current;if(current){current.onresult=current.onerror=current.onend=null;try{current.abort();}catch{}rec.current=null;}if(utterance.current){utterance.current.onend=null;utterance.current.onerror=null;window.speechSynthesis.cancel();utterance.current=null;}},[]);
  function mic(){if(listening){stopMic();return;}if(!RecognitionClass)return;stopSpeech();try{const r=new RecognitionClass();r.lang='en';r.interimResults=false;r.continuous=false;r.onresult=e=>{const text=Array.from(e.results).map(result=>result[0]?.transcript??'').join(' ').trim();if(text)onTranscript(text);};r.onerror=()=>{onStatus('Voice input failed. You can still type your message.');setListening(false);rec.current=null;};r.onend=()=>{setListening(false);rec.current=null;};rec.current=r;r.start();setListening(true);}catch{rec.current=null;setListening(false);onStatus('Microphone unavailable. You can still type your message.');}}
  function speak(text:string){if(speaking){stopSpeech();return;}if(!speechAvailable||!text)return;stopMic();try{const u=new SpeechSynthesisUtterance(text);u.lang='en';u.onend=u.onerror=()=>{utterance.current=null;setSpeaking(false);};utterance.current=u;window.speechSynthesis.speak(u);setSpeaking(true);}catch{setSpeaking(false);onStatus('Speech playback unavailable.');}}
  return {mic,speak,listening,speaking,recognitionAvailable:Boolean(RecognitionClass),speechAvailable,stopMic,stopSpeech};
}
