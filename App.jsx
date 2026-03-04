import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  Send, Menu, ChevronLeft, Image as ImageIcon,
  Check, CheckCheck, MessageCircle, Mic, Settings, 
  Palette, Zap, User as UserIcon, X, Monitor,
  Type, Video, FileText, Smile, Users, Trash2, Shield,
  Music, MapPin, Contact, BarChart2, PlaySquare
} from 'lucide-react';

const BOT_TOKEN = '8715185766:AAFa6DQQhdNRuT6uykhX22e3NGa6FgFbkQs';
const API_BASE = `https://api.telegram.org/bot${BOT_TOKEN}`;
const FILE_BASE = `https://api.telegram.org/file/bot${BOT_TOKEN}`;

const GlobalStyles = () => (
  <style>{`
    @keyframes slideIn {
      from { opacity: 0; transform: translateY(10px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes popIn {
      0% { opacity: 0; transform: scale(0.95); }
      100% { opacity: 1; transform: scale(1); }
    }
    .animate-pop { animation: popIn 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
    .animate-slide { animation: slideIn 0.2s ease-out forwards; }
    
    .font-comic { font-family: 'Comic Sans MS', 'Chalkboard SE', 'Marker Felt', sans-serif; }
    .glass-panel { backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); transform: translateZ(0); }
    
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: rgba(150, 150, 150, 0.3); border-radius: 10px; }
    ::-webkit-scrollbar-thumb:hover { background: rgba(150, 150, 150, 0.5); }

    video, img { transform: translateZ(0); will-change: transform; }
    .animate-spin-slow { animation: spin 3s linear infinite; }
    @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  `}</style>
);

export default function App() {
  const [me, setMe] = useState(null);
  const [chats, setChats] = useState(() => JSON.parse(localStorage.getItem('kru_chats') || '{}'));
  const [messages, setMessages] = useState(() => JSON.parse(localStorage.getItem('kru_messages') || '{}'));
  const [participants, setParticipants] = useState(() => JSON.parse(localStorage.getItem('kru_participants') || '{}'));
  const [activeChatId, setActiveChatId] = useState(null);
  
  const [inputText, setInputText] = useState('');
  const [isMobileListVisible, setIsMobileListVisible] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showChatInfo, setShowChatInfo] = useState(false);
  
  const [avatarCache, setAvatarCache] = useState({});
  const [mediaCache, setMediaCache] = useState({});
  const mediaCacheRef = useRef({});

  const [settings, setSettings] = useState(() => {
    const saved = localStorage.getItem('kru_settings');
    return saved ? JSON.parse(saved) : {
      theme: 'midnight', 
      wallpaper: 'gradient', 
      showAvatars: true,
      speedMode: 'ultra',
      fontSize: 'md',
      fontFamily: 'sans',
      animations: 'full'
    };
  });

  const messagesEndRef = useRef(null);
  const pollingRef = useRef(null);
  const isPollingRef = useRef(false);
  const maxHistoryLength = 300;

  useEffect(() => { mediaCacheRef.current = mediaCache; }, [mediaCache]);

  useEffect(() => {
    const timer = setTimeout(() => {
      localStorage.setItem('kru_chats', JSON.stringify(chats));
      localStorage.setItem('kru_messages', JSON.stringify(messages));
      localStorage.setItem('kru_participants', JSON.stringify(participants));
      localStorage.setItem('kru_settings', JSON.stringify(settings));
    }, 1000);
    return () => clearTimeout(timer);
  }, [chats, messages, participants, settings]);

  const scrollToBottom = useCallback((smooth = true) => {
    if (settings.animations !== 'none' && smooth) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else {
      messagesEndRef.current?.scrollIntoView();
    }
  }, [settings.animations]);

  useEffect(() => {
    if (activeChatId) scrollToBottom(false);
  }, [messages[activeChatId], activeChatId, scrollToBottom]);

  const getPollingParams = () => {
    switch(settings.speedMode) {
      case 'ultra': return { timeout: 50, delay: 0 };
      case 'fast': return { timeout: 30, delay: 100 };
      default: return { timeout: 10, delay: 500 };
    }
  };

  const startTrueLongPolling = useCallback(async (currentOffset) => {
    if (!isPollingRef.current) return;
    
    const { timeout, delay } = getPollingParams();
    try {
      const res = await fetch(`${API_BASE}/getUpdates?offset=${currentOffset}&timeout=${timeout}`);
      const data = await res.json();

      if (data.ok && data.result.length > 0) {
        let maxUpdateId = currentOffset;
        data.result.forEach(update => {
          maxUpdateId = Math.max(maxUpdateId, update.update_id);
          processUpdateBatched(update);
        });
        pollingRef.current = setTimeout(() => startTrueLongPolling(maxUpdateId + 1), delay);
      } else {
        pollingRef.current = setTimeout(() => startTrueLongPolling(currentOffset), delay);
      }
    } catch (err) {
      pollingRef.current = setTimeout(() => startTrueLongPolling(currentOffset), 2000);
    }
  }, [settings.speedMode, activeChatId]); // eslint-disable-line

  useEffect(() => {
    const initBot = async () => {
      try {
        const res = await fetch(`${API_BASE}/getMe`);
        const data = await res.json();
        if (data.ok) {
          setMe(data.result);
          if (!isPollingRef.current) {
            isPollingRef.current = true;
            startTrueLongPolling(0);
          }
        }
      } catch (err) { console.error("Ошибка инициализации:", err); }
    };
    initBot();
    return () => { isPollingRef.current = false; if (pollingRef.current) clearTimeout(pollingRef.current); };
  }, [startTrueLongPolling]);

  const processUpdateBatched = (update) => {
    const msg = update.message || update.channel_post || update.edited_message || update.edited_channel_post;
    if (!msg || !msg.chat) return;

    const chatId = msg.chat.id;

    if (msg.from) {
      setParticipants(prev => {
        const chatParts = prev[chatId] || {};
        if (!chatParts[msg.from.id]) {
          return { ...prev, [chatId]: { ...chatParts, [msg.from.id]: msg.from } };
        }
        return prev;
      });
      if (settings.showAvatars) loadAvatar(msg.from.id);
    }

    const fileIdToLoad = getMediaFileId(msg);
    if (fileIdToLoad && !mediaCacheRef.current[fileIdToLoad]) {
      fetchFile(fileIdToLoad);
    }

    setChats(prev => {
      const isUnread = chatId !== activeChatId;
      return {
        ...prev,
        [chatId]: {
          id: chatId,
          title: String(msg.chat.title || msg.chat.first_name || msg.chat.username || 'Чат'),
          type: msg.chat.type,
          lastMessage: msg.text || getMediaDescription(msg),
          date: msg.date,
          unreadCount: (prev[chatId]?.unreadCount || 0) + (isUnread ? 1 : 0)
        }
      };
    });

    setMessages(prev => {
      const history = prev[chatId] || [];
      if (update.edited_message || update.edited_channel_post) {
        return {
          ...prev,
          [chatId]: history.map(m => m.message_id === msg.message_id ? { ...msg, isEdited: true } : m)
        };
      }
      if (history.some(m => m.message_id === msg.message_id)) return prev;
      const newHistory = [...history, msg].slice(-maxHistoryLength); 
      return { ...prev, [chatId]: newHistory };
    });
  };

  const getMediaFileId = (msg) => {
    if (msg.photo) return msg.photo[msg.photo.length - 1].file_id;
    if (msg.video) return msg.video.file_id;
    if (msg.video_note) return msg.video_note.file_id;
    if (msg.sticker) return msg.sticker.file_id;
    if (msg.voice) return msg.voice.file_id;
    if (msg.audio) return msg.audio.file_id;
    if (msg.document) return msg.document.file_id;
    if (msg.animation) return msg.animation.file_id;
    return null;
  };

  const getMediaDescription = (msg) => {
    if (msg.photo) return '📷 Фото';
    if (msg.video) return '🎥 Видео';
    if (msg.video_note) return '⭕ Кружок';
    if (msg.sticker) return '✨ Стикер';
    if (msg.voice) return '🎤 Голосовое';
    if (msg.audio) return '🎵 Аудио';
    if (msg.animation) return '🎞 GIF';
    if (msg.document) return '📄 Файл';
    if (msg.location) return '📍 Геолокация';
    if (msg.contact) return '👤 Контакт';
    if (msg.poll) return '📊 Опрос';
    if (msg.dice) return `🎲 Кубик`;
    return 'Медиа';
  };

  const loadAvatar = async (userId) => {
    if (avatarCache[userId] || avatarCache[userId] === 'loading') return;
    setAvatarCache(p => ({ ...p, [userId]: 'loading' }));
    try {
      const res = await fetch(`${API_BASE}/getUserProfilePhotos?user_id=${userId}&limit=1`);
      const data = await res.json();
      if (data.ok && data.result.total_count > 0) {
        const fileId = data.result.photos[0][0].file_id;
        const fRes = await fetch(`${API_BASE}/getFile?file_id=${fileId}`);
        const fData = await fRes.json();
        if (fData.ok) setAvatarCache(p => ({ ...p, [userId]: `${FILE_BASE}/${fData.result.file_path}` }));
      } else {
        setAvatarCache(p => ({ ...p, [userId]: null })); 
      }
    } catch (e) {
      setAvatarCache(p => ({ ...p, [userId]: null }));
    }
  };

  const fetchFile = async (fileId) => {
    if (!fileId || mediaCacheRef.current[fileId]) return;
    try {
      mediaCacheRef.current[fileId] = 'loading';
      setMediaCache(p => ({ ...p, [fileId]: 'loading' }));
      const res = await fetch(`${API_BASE}/getFile?file_id=${fileId}`);
      const data = await res.json();
      if (data.ok) {
        const url = `${FILE_BASE}/${data.result.file_path}`;
        mediaCacheRef.current[fileId] = url;
        setMediaCache(p => ({ ...p, [fileId]: url }));
      }
    } catch (e) { console.error("Ошибка загрузки файла", e); }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputText.trim() || !activeChatId) return;
    const text = inputText;
    setInputText('');
    
    try {
      const tempId = Date.now();
      const tempMsg = {
        message_id: tempId,
        from: me,
        chat: chats[activeChatId],
        date: Math.floor(Date.now() / 1000),
        text: text,
        isTemp: true
      };
      setMessages(prev => ({ ...prev, [activeChatId]: [...(prev[activeChatId] || []), tempMsg] }));
      scrollToBottom();

      const res = await fetch(`${API_BASE}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: activeChatId, text: text })
      });
      
      const data = await res.json();
      if (data.ok) {
        setMessages(prev => ({
          ...prev,
          [activeChatId]: prev[activeChatId].map(m => m.message_id === tempId ? data.result : m)
        }));
      }
    } catch (e) { console.error("Send error", e); }
  };

  const deleteMessageLocally = (messageId) => {
    setMessages(prev => {
      const history = prev[activeChatId] || [];
      return {
        ...prev,
        [activeChatId]: history.map(m => m.message_id === messageId ? { ...m, isDeleted: true, text: '🚫 Сообщение удалено', photo: null, video: null, video_note: null, sticker: null, voice: null, document: null, audio: null, animation: null } : m)
      };
    });
  };

  const getUserColor = useCallback((userId) => {
    const colors = ['text-red-500', 'text-green-500', 'text-blue-500', 'text-yellow-500', 'text-purple-500', 'text-pink-500', 'text-indigo-500', 'text-teal-500', 'text-orange-500'];
    return colors[userId % colors.length];
  }, []);

  const getThemeClasses = useCallback(() => {
    switch(settings.theme) {
      case 'dark': return { bg: 'bg-black text-white', panel: 'bg-[#121212]/95 border-gray-800', msgMe: 'bg-blue-600 text-white border-blue-700', msgOther: 'bg-[#1e1e1e] text-gray-200 border-gray-800' };
      case 'gray': return { bg: 'bg-[#1c1c1e] text-gray-100', panel: 'bg-[#2c2c2e]/95 border-gray-700', msgMe: 'bg-[#0a84ff] text-white border-[#0070e6]', msgOther: 'bg-[#3a3a3c] text-white border-gray-600' };
      case 'midnight': return { bg: 'bg-[#0f172a] text-slate-200', panel: 'bg-[#1e293b]/95 border-slate-700', msgMe: 'bg-indigo-600 text-white border-indigo-700', msgOther: 'bg-[#334155] text-white border-slate-600' };
      case 'hacker': return { bg: 'bg-black text-green-500', panel: 'bg-black/95 border-green-800', msgMe: 'bg-green-900/40 text-green-400 border border-green-700', msgOther: 'bg-black text-green-600 border border-green-900' };
      case 'ocean': return { bg: 'bg-gradient-to-br from-slate-900 to-cyan-950 text-white', panel: 'bg-slate-900/80 border-cyan-900', msgMe: 'bg-cyan-700 text-white border-cyan-600', msgOther: 'bg-slate-800/90 text-cyan-50 border-slate-700' };
      default: return { bg: 'bg-slate-100 text-gray-900', panel: 'bg-white/90 border-gray-200', msgMe: 'bg-blue-500 text-white border-blue-600', msgOther: 'bg-white text-gray-800 border-gray-200 shadow-sm' };
    }
  }, [settings.theme]);

  const getWallpaper = () => {
    switch(settings.wallpaper) {
      case 'solid': return 'bg-slate-200 dark:bg-slate-900';
      case 'pattern': return 'bg-[url("https://www.transparenttextures.com/patterns/cubes.png")] bg-repeat bg-black/5 dark:bg-white/5';
      case 'gradient': return 'bg-gradient-to-br from-blue-100/40 to-purple-100/40 dark:from-blue-900/20 dark:to-purple-900/20';
      default: return '';
    }
  };

  const getFontFamily = useCallback(() => {
    switch(settings.fontFamily) {
      case 'serif': return 'font-serif';
      case 'mono': return 'font-mono';
      case 'comic': return 'font-comic';
      default: return 'font-sans';
    }
  }, [settings.fontFamily]);

  const t = getThemeClasses();
  const fontClass = `${settings.fontSize === 'sm' ? 'text-xs' : settings.fontSize === 'lg' ? 'text-lg' : settings.fontSize === 'xl' ? 'text-xl' : 'text-[15px]'} ${getFontFamily()}`;
  const animClass = settings.animations === 'full' ? 'animate-pop' : settings.animations === 'minimal' ? 'animate-slide' : '';

  const sortedChats = useMemo(() => Object.values(chats).sort((a,b) => b.date - a.date), [chats]);

  return (
    <div className={`flex h-screen w-full transition-colors duration-500 overflow-hidden ${t.bg}`}>
      <GlobalStyles />
      
      <div className="flex w-full h-full max-w-[1600px] mx-auto md:p-2 lg:p-4">
        <div className={`flex w-full h-full glass-panel md:rounded-3xl overflow-hidden relative shadow-2xl border ${t.panel.split(' ')[1]}`}>
          
          <div className={`w-full md:w-[320px] lg:w-[380px] flex flex-col border-r z-20 ${t.panel} ${isMobileListVisible ? 'flex' : 'hidden md:flex'}`}>
            <div className="p-4 flex items-center justify-between border-b border-inherit">
              <div className="flex items-center gap-3">
                <button onClick={() => setShowSettings(true)} className="p-2 hover:bg-black/10 rounded-full transition-all active:scale-95">
                  <Menu size={24} />
                </button>
                <div>
                  <h1 className="font-bold text-lg tracking-tight">KakRegUrona</h1>
                  <p className="text-[10px] opacity-80 flex items-center gap-1 font-mono text-green-500">
                    <Zap size={10}/> {settings.speedMode.toUpperCase()} SPEED
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1 relative">
              {sortedChats.length === 0 && (
                <div className="p-8 text-center opacity-50 flex flex-col items-center">
                  <Smile size={40} className="mb-2"/>
                  <p>Жду сообщений...</p>
                </div>
              )}
              {sortedChats.map(chat => (
                <div 
                  key={chat.id} 
                  onClick={() => {
                    setActiveChatId(chat.id); 
                    setIsMobileListVisible(false);
                    setChats(p => ({...p, [chat.id]: {...p[chat.id], unreadCount: 0}}));
                  }} 
                  className={`flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition-all duration-200 
                    ${activeChatId === chat.id ? (settings.theme === 'hacker' ? 'bg-green-900/40 border border-green-500' : 'bg-blue-600 text-white shadow-md') : 'hover:bg-black/5 dark:hover:bg-white/5 border border-transparent'}`}
                >
                  <div className="relative w-12 h-12 flex-shrink-0">
                    <div className={`w-full h-full rounded-full flex items-center justify-center font-bold overflow-hidden shadow-inner ${activeChatId === chat.id && settings.theme !== 'hacker' ? 'bg-blue-400' : 'bg-gradient-to-tr from-blue-400 to-indigo-500 text-white'}`}>
                      {settings.showAvatars && avatarCache[chat.id] && avatarCache[chat.id] !== 'loading' 
                        ? <img src={avatarCache[chat.id]} className="w-full h-full object-cover" alt="avatar"/> 
                        : <Users size={20} className={chat.type === 'private' ? 'hidden' : 'block'} /> || chat.title?.[0]}
                    </div>
                    {chat.unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full border-2 border-inherit animate-pulse">
                        {chat.unreadCount}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-0.5">
                      <span className="font-semibold truncate text-[15px]">{chat.title}</span>
                      <span className={`text-[11px] whitespace-nowrap ml-2 ${activeChatId === chat.id ? 'opacity-90 text-blue-100' : 'opacity-50'}`}>
                        {new Date(chat.date*1000).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}
                      </span>
                    </div>
                    <p className={`text-[13px] truncate ${activeChatId === chat.id ? 'opacity-90 text-blue-50' : 'opacity-60'}`}>
                      {chat.lastMessage}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`flex-1 flex flex-col h-full relative ${getWallpaper()} ${!activeChatId && 'hidden md:flex'}`}>
            {activeChatId ? (
              <>
                <div className={`h-[68px] flex justify-between items-center px-4 border-b z-10 ${t.panel} cursor-pointer hover:bg-black/5 transition-colors`} onClick={() => setShowChatInfo(true)}>
                  <div className="flex items-center flex-1 min-w-0">
                    <button onClick={(e) => {e.stopPropagation(); setIsMobileListVisible(true)}} className="md:hidden mr-3 p-1 -ml-2 rounded-full hover:bg-black/10"><ChevronLeft size={28}/></button>
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-600 mr-3 flex items-center justify-center text-white font-bold overflow-hidden flex-shrink-0">
                      {settings.showAvatars && avatarCache[activeChatId] && avatarCache[activeChatId] !== 'loading' 
                        ? <img src={avatarCache[activeChatId]} className="w-full h-full object-cover" alt="avatar"/> 
                        : chats[activeChatId]?.title?.[0]}
                    </div>
                    <div className="truncate">
                      <h2 className="font-bold text-[16px] leading-tight truncate">{chats[activeChatId]?.title}</h2>
                      <p className="text-[12px] opacity-60 truncate">
                        {chats[activeChatId]?.type === 'private' ? 'Личный чат' : `${Object.keys(participants[activeChatId] || {}).length} участников`}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 sm:p-4 space-y-4 relative">
                  {(messages[activeChatId] || []).map((msg, i) => {
                    const isMe = msg.from?.id === me?.id || msg.isTemp;
                    const showSenderName = !isMe && chats[activeChatId].type !== 'private';
                    const fileId = getMediaFileId(msg);
                    const mediaUrl = fileId ? mediaCache[fileId] : null;
                    const isLoadingMedia = mediaUrl === 'loading';

                    return (
                      <div key={msg.message_id || i} className={`flex w-full group ${isMe ? 'justify-end' : 'justify-start'} ${animClass}`}>
                        
                        {!isMe && settings.showAvatars && (
                          <div className="w-8 h-8 rounded-full bg-slate-300 mr-2 flex-shrink-0 overflow-hidden self-end mb-1 border border-black/10 shadow-sm">
                             {avatarCache[msg.from?.id] && avatarCache[msg.from?.id] !== 'loading' 
                              ? <img src={avatarCache[msg.from?.id]} className="w-full h-full object-cover" alt="user"/>
                              : <div className="w-full h-full flex items-center justify-center text-xs font-bold bg-gradient-to-tr from-blue-400 to-indigo-500 text-white">{msg.from?.first_name?.[0] || 'U'}</div>}
                          </div>
                        )}

                        <div className={`relative max-w-[90%] sm:max-w-[75%] p-3 rounded-2xl ${fontClass} ${isMe ? `${t.msgMe} rounded-br-sm` : `${t.msgOther} rounded-bl-sm`} border shadow-sm`}>
                          <button onClick={() => deleteMessageLocally(msg.message_id)} className={`absolute top-2 ${isMe ? '-left-8' : '-right-8'} opacity-0 group-hover:opacity-100 transition-opacity p-1.5 bg-red-500 hover:bg-red-600 text-white rounded-full shadow-md z-10`} title="Удалить локально">
                            <Trash2 size={12} />
                          </button>

                          {showSenderName && !msg.isDeleted && (
                            <span className={`text-[12px] font-bold block mb-1 cursor-pointer hover:underline ${getUserColor(msg.from?.id)}`}>
                              {msg.from?.first_name} {msg.from?.last_name || ''}
                            </span>
                          )}

                          {msg.reply_to_message && !msg.isDeleted && (
                            <div className="mb-2 p-2 rounded-xl bg-black/10 dark:bg-white/10 border-l-4 border-blue-400 text-[13px] flex flex-col cursor-pointer hover:bg-black/15 transition-colors shadow-inner">
                              <span className={`font-bold truncate ${getUserColor(msg.reply_to_message.from?.id)}`}>
                                {msg.reply_to_message.from?.first_name}
                              </span>
                              <span className="truncate opacity-80 mt-0.5">
                                {msg.reply_to_message.text || getMediaDescription(msg.reply_to_message)}
                              </span>
                            </div>
                          )}

                          {!msg.isDeleted && (
                            <div className="space-y-2 mb-1">
                              {msg.photo && (
                                <div className="relative rounded-xl overflow-hidden bg-black/10 min-h-[100px]">
                                  {isLoadingMedia ? <div className="h-40 flex items-center justify-center animate-pulse"><ImageIcon size={32} className="opacity-30"/></div> : 
                                   mediaUrl ? <img src={mediaUrl} className="max-w-full max-h-[400px] object-cover cursor-pointer hover:opacity-90 transition-opacity rounded-xl" alt="content"/> : null}
                                </div>
                              )}
                              
                              {msg.video && (
                                <div className="relative rounded-xl overflow-hidden bg-black/20">
                                  {isLoadingMedia ? <div className="h-40 flex items-center justify-center animate-pulse"><Video size={32} className="opacity-30"/></div> :
                                   mediaUrl ? <video src={mediaUrl} controls preload="metadata" className="max-w-full max-h-[400px] bg-black rounded-xl"/> : null}
                                </div>
                              )}

                              {msg.video_note && (
                                <div className="flex justify-center my-2">
                                  <div className={`relative w-48 h-48 sm:w-60 sm:h-60 rounded-full overflow-hidden border-[4px] ${isMe ? 'border-white/50' : 'border-blue-400'} shadow-2xl`}>
                                    {isLoadingMedia ? <div className="w-full h-full bg-black/10 animate-pulse flex items-center justify-center"><PlaySquare size={32} className="opacity-30"/></div> :
                                     mediaUrl ? <video src={mediaUrl} autoPlay loop muted playsInline className="w-full h-full object-cover scale-[1.05]"/> : null}
                                  </div>
                                </div>
                              )}

                              {msg.animation && (
                                <div className="relative rounded-xl overflow-hidden bg-black/10">
                                  {isLoadingMedia ? <div className="h-32 flex items-center justify-center animate-pulse"><PlaySquare size={32} className="opacity-30"/></div> :
                                   mediaUrl ? <video src={mediaUrl} autoPlay loop muted playsInline className="max-w-full max-h-[300px] rounded-xl"/> : null}
                                </div>
                              )}

                              {msg.sticker && (
                                <div className="flex justify-start my-1">
                                  {isLoadingMedia ? <div className="w-32 h-32 animate-pulse bg-black/5 rounded-xl"></div> :
                                   mediaUrl ? (
                                    msg.sticker.is_video ? (
                                      <video src={mediaUrl} autoPlay loop muted playsInline className="w-36 h-36 object-contain"/>
                                    ) : (
                                      <img src={mediaUrl} className="w-36 h-36 object-contain drop-shadow-xl hover:scale-105 transition-transform cursor-pointer" alt="sticker"/>
                                    )
                                  ) : null}
                                </div>
                              )}

                              {msg.voice && (
                                <div className={`flex items-center gap-2 p-1.5 rounded-full ${isMe ? 'bg-white/20' : 'bg-blue-500/10'}`}>
                                  <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-white ${isMe ? 'bg-white/30' : 'bg-blue-500'}`}><Mic size={18}/></div>
                                  {isLoadingMedia ? <div className="h-8 w-32 animate-pulse bg-black/10 rounded-full"></div> :
                                   mediaUrl ? <audio controls src={mediaUrl} className="h-8 w-40 sm:w-56 scale-90 origin-left" /> : null}
                                </div>
                              )}

                              {msg.audio && (
                                <div className={`flex items-center gap-3 p-3 rounded-xl ${isMe ? 'bg-white/20' : 'bg-blue-500/10'}`}>
                                  <div className="w-10 h-10 rounded-full bg-purple-500 text-white flex items-center justify-center"><Music size={18}/></div>
                                  <div className="flex-1 min-w-0">
                                    <p className="truncate font-bold text-sm">{msg.audio.title || 'Аудио'}</p>
                                    <p className="text-xs opacity-70 truncate">{msg.audio.performer || 'Неизвестен'}</p>
                                    {mediaUrl && <audio controls src={mediaUrl} className="h-8 w-full mt-2 scale-90 origin-left" />}
                                  </div>
                                </div>
                              )}

                              {msg.document && (
                                <div className="flex items-center gap-3 p-3 bg-black/10 dark:bg-white/10 rounded-xl hover:bg-black/15 transition-colors cursor-pointer">
                                  <div className="w-10 h-10 rounded-lg bg-blue-500 text-white flex items-center justify-center shadow-md"><FileText size={20}/></div>
                                  <div className="flex-1 min-w-0">
                                    <p className="truncate font-bold text-sm">{msg.document.file_name}</p>
                                    <p className="text-xs opacity-60">{(msg.document.file_size / 1024 / 1024).toFixed(2)} MB</p>
                                  </div>
                                </div>
                              )}

                              {msg.location && (
                                <div className="flex items-center gap-2 p-3 bg-black/5 rounded-xl">
                                  <MapPin size={24} className="text-red-500"/>
                                  <div className="text-sm">
                                    <p className="font-bold">Геолокация</p>
                                    <a href={`https://maps.google.com/?q=${msg.location.latitude},${msg.location.longitude}`} target="_blank" className="text-blue-400 hover:underline text-xs" rel="noreferrer">Открыть на карте</a>
                                  </div>
                                </div>
                              )}

                              {msg.poll && (
                                <div className="p-3 bg-black/5 rounded-xl border border-black/10">
                                  <p className="font-bold text-sm mb-2 flex items-center gap-2"><BarChart2 size={16}/> {msg.poll.question}</p>
                                  <div className="space-y-1">
                                    {msg.poll.options.map((opt, idx) => (
                                      <div key={idx} className="text-xs p-2 bg-black/5 rounded-lg flex justify-between">
                                        <span>{opt.text}</span>
                                        <span className="font-bold">{opt.voter_count}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {(msg.text || msg.caption) && (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {msg.text || msg.caption}
                            </p>
                          )}

                          <div className={`text-[10px] flex items-center gap-1 mt-1.5 ${isMe ? 'justify-end text-white/80' : 'justify-end opacity-60'}`}>
                            {msg.isEdited && <span className="italic mr-1">изменено</span>}
                            <span>{new Date(msg.date*1000).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                            {isMe && (
                              msg.isTemp ? <Check size={12} className="opacity-50"/> : <CheckCheck size={12} className="text-blue-200"/>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} className="h-4" />
                </div>

                <div className={`p-3 md:p-4 z-10 ${t.panel} border-t border-inherit`}>
                  <form onSubmit={handleSendMessage} className="flex gap-2 max-w-4xl mx-auto relative">
                    <button type="button" className="p-3 text-gray-400 hover:text-blue-500 transition-colors hidden sm:block">
                      <Smile size={24}/>
                    </button>
                    <input 
                      value={inputText} 
                      onChange={e => setInputText(e.target.value)} 
                      placeholder="Написать сообщение..." 
                      className={`flex-1 bg-black/10 dark:bg-white/10 rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-blue-500 transition-all ${getFontFamily()} ${t.bg.includes('text-white') ? 'text-white placeholder-gray-400' : 'text-black placeholder-gray-500'}`}
                    />
                    <button 
                      type="submit" 
                      disabled={!inputText.trim()}
                      className="p-3.5 bg-blue-600 text-white rounded-2xl shadow-lg hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95 flex items-center justify-center"
                    >
                      <Send size={20} className={inputText.trim() ? 'translate-x-0.5' : ''}/>
                    </button>
                  </form>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center opacity-30 pointer-events-none">
                <div className="w-32 h-32 rounded-full bg-black/10 flex items-center justify-center mb-6 shadow-inner">
                  <MessageCircle size={64} />
                </div>
                <h2 className="text-2xl font-bold tracking-tight">KakRegUrona Ждет!</h2>
                <p className="mt-2 text-center max-w-sm">Система True Long Polling активна. Сообщения появятся здесь моментально.</p>
              </div>
            )}

            {showChatInfo && activeChatId && (
               <div className="absolute inset-0 z-40 bg-black/40 backdrop-blur-md flex justify-end">
                 <div className={`w-full max-w-md h-full shadow-2xl p-6 overflow-y-auto animate-slide border-l ${t.panel} ${t.bg}`}>
                    <div className="flex justify-between items-center mb-6">
                      <h2 className="text-xl font-bold">Информация о чате</h2>
                      <button onClick={() => setShowChatInfo(false)} className="p-2 hover:bg-black/10 rounded-full"><X/></button>
                    </div>

                    <div className="flex flex-col items-center text-center mb-8">
                      <div className="w-28 h-28 rounded-full bg-gradient-to-tr from-blue-500 to-purple-600 text-white flex items-center justify-center text-4xl font-bold mb-4 shadow-2xl overflow-hidden border-4 border-white/10">
                        {settings.showAvatars && avatarCache[activeChatId] && avatarCache[activeChatId] !== 'loading' 
                          ? <img src={avatarCache[activeChatId]} className="w-full h-full object-cover" alt="chat-avatar"/> 
                          : chats[activeChatId]?.title?.[0]}
                      </div>
                      <h3 className="text-2xl font-bold">{chats[activeChatId]?.title}</h3>
                      <p className="opacity-60 uppercase tracking-widest text-xs mt-1">{chats[activeChatId]?.type}</p>
                    </div>

                    <div className="mb-6">
                      <h4 className="text-sm font-bold uppercase tracking-wider opacity-50 mb-3 flex items-center gap-2"><Users size={16}/> База участников ({Object.keys(participants[activeChatId] || {}).length})</h4>
                      <div className="bg-black/10 dark:bg-white/5 rounded-2xl overflow-hidden shadow-inner">
                        {Object.values(participants[activeChatId] || {}).length === 0 ? (
                          <div className="p-4 text-center opacity-50 text-sm">Ждем активности...</div>
                        ) : (
                          Object.values(participants[activeChatId] || {}).map(user => (
                            <div key={user.id} className="flex items-center gap-3 p-3 border-b border-black/5 dark:border-white/5 last:border-0 hover:bg-black/5 transition-colors cursor-pointer">
                              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-400 to-blue-600 flex items-center justify-center text-white overflow-hidden text-sm shadow-md">
                                {avatarCache[user.id] && avatarCache[user.id] !== 'loading' 
                                  ? <img src={avatarCache[user.id]} className="w-full h-full object-cover" alt="user"/> 
                                  : user.first_name?.[0]}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className={`font-bold truncate text-[14px] ${getUserColor(user.id)}`}>{user.first_name} {user.last_name || ''}</p>
                                {user.username && <p className="text-[11px] opacity-60">@{user.username}</p>}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                 </div>
               </div>
            )}
          </div>

          {showSettings && (
            <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-md flex justify-start">
              <div className={`w-full max-w-sm h-full shadow-2xl p-6 overflow-y-auto animate-slide border-r ${t.panel} ${t.bg}`}>
                <div className="flex justify-between items-center mb-8 sticky top-0 bg-inherit py-2 z-10 border-b border-black/10 dark:border-white/10">
                  <h2 className="text-2xl font-bold flex items-center gap-2"><Settings className="text-blue-500 animate-spin-slow" /> Контроль</h2>
                  <button onClick={() => setShowSettings(false)} className="p-2 hover:bg-black/10 rounded-full"><X/></button>
                </div>

                <div className="space-y-8 pb-10">
                  <section>
                    <h3 className="text-xs font-bold uppercase tracking-widest opacity-50 mb-3 flex items-center gap-2 text-green-500"><Zap size={14}/> Движок (Polling)</h3>
                    <div className="flex flex-col gap-2">
                      {[ 
                        {id:'ultra', label:'ULTRA (Мгновенно)', desc: 'True Long Polling 50s. Задержка 0ms.'}, 
                        {id:'fast', label:'FAST (Быстро)', desc: 'Polling 30s. Задержка 100ms.'}, 
                        {id:'normal', label:'NORMAL (Стандарт)', desc: 'Polling 10s. Меньше нагрузки.'} 
                      ].map(v => (
                        <button key={v.id} onClick={() => setSettings(s => ({...s, speedMode: v.id}))} className={`p-3 rounded-xl border text-left transition-all ${settings.speedMode === v.id ? 'border-green-500 bg-green-500/10 shadow-lg scale-[1.02]' : 'border-black/10 dark:border-white/10 hover:bg-black/5'}`}>
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-sm">{v.label}</span>
                            <Zap size={16} className={settings.speedMode === v.id ? 'text-green-500 animate-pulse' : 'opacity-20'} />
                          </div>
                          <p className="text-[10px] opacity-50 mt-1">{v.desc}</p>
                        </button>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h3 className="text-xs font-bold uppercase tracking-widest opacity-50 mb-3 flex items-center gap-2"><Palette size={14}/> Темы оформления</h3>
                    <div className="grid grid-cols-2 gap-2">
                      {['ios-light', 'dark', 'gray', 'midnight', 'ocean', 'hacker'].map(thm => (
                        <button key={thm} onClick={() => setSettings(s => ({...s, theme: thm}))} className={`p-3 rounded-xl border text-sm capitalize font-medium transition-all ${settings.theme === thm ? 'border-blue-500 bg-blue-500/10 shadow-inner' : 'border-black/10 dark:border-white/10 hover:bg-black/5'}`}>
                          {thm}
                        </button>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h3 className="text-xs font-bold uppercase tracking-widest opacity-50 mb-3 flex items-center gap-2"><Type size={14}/> Текст и Шрифт</h3>
                    <div className="space-y-3">
                      <div className="bg-black/5 dark:bg-white/5 p-1 rounded-xl flex gap-1">
                        {[ {id:'sm', l:'A'}, {id:'md', l:'A', b:true}, {id:'lg', l:'A', s:'text-lg'}, {id:'xl', l:'A', s:'text-xl'} ].map(sz => (
                          <button key={sz.id} onClick={() => setSettings(s => ({...s, fontSize: sz.id}))} className={`flex-1 py-2 rounded-lg flex items-center justify-center transition-all ${settings.fontSize === sz.id ? 'bg-white text-black shadow-sm font-bold' : 'hover:bg-black/5'}`}>
                            <span className={`${sz.s || 'text-sm'} ${sz.b ? 'font-medium' : ''}`}>{sz.l}</span>
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {['sans', 'serif', 'mono', 'comic'].map(fnt => (
                          <button key={fnt} onClick={() => setSettings(s => ({...s, fontFamily: fnt}))} className={`p-2 rounded-xl border text-sm transition-all ${fnt === 'sans' ? 'font-sans' : fnt === 'serif' ? 'font-serif' : fnt === 'mono' ? 'font-mono' : 'font-comic'} ${settings.fontFamily === fnt ? 'border-blue-500 bg-blue-500/10' : 'border-black/10 dark:border-white/10 hover:bg-black/5'}`}>
                            {fnt === 'sans' ? 'Standard' : fnt === 'serif' ? 'Classic' : fnt === 'mono' ? 'Terminal' : 'Funky'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>
                </div>

                <div className="mt-auto pt-6 border-t border-black/10 dark:border-white/10 text-center opacity-40 text-[11px] flex flex-col items-center gap-1 font-mono">
                  <Shield size={24} className="mb-1 text-green-500" />
                  <b>KakRegUrona ULTRA v4.0.1</b>
                  <span>True Long Polling Engine Active</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
