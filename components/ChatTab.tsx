import React, { useState, useEffect } from 'react';
import { Message, Owner, User } from '../types';
import { MessageSquare, Send, CheckCheck, Phone, Search, Users } from 'lucide-react';

interface ChatTabProps {
  messages: Message[];
  setMessages: (data: Message[] | ((prev: Message[]) => Message[])) => void;
  owners: Owner[];
  user: User | null;
  defaultOwnerId?: string;
}

export const ChatTab: React.FC<ChatTabProps> = ({
  messages,
  setMessages,
  owners,
  user,
  defaultOwnerId = ''
}) => {
  const isFarmer = user?.role === 'farmer';
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>(defaultOwnerId || owners[0]?.id || '1');
  const [inputText, setInputText] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'active' | 'empty'>('all');
  const [mobilePanel, setMobilePanel] = useState<'owners' | 'chat'>(isFarmer ? 'chat' : 'owners');

  useEffect(() => {
    if (!isFarmer && defaultOwnerId && owners.some(o => o.id === defaultOwnerId)) {
      setSelectedOwnerId(defaultOwnerId);
    }
  }, [defaultOwnerId, isFarmer, owners]);

  const selectedOwner = owners.find(o => o.id === selectedOwnerId) || owners[0];

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !selectedOwner) return;

    const newMessage: Message = {
      id: Math.random().toString(36).substr(2, 9),
      ownerId: selectedOwner.id,
      senderRole: user?.role || 'expert',
      senderId: user?.id || '1',
      senderName: user?.name || 'کارشناس سامانه',
      text: inputText.trim(),
      createdAt: 'امروز ' + new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
      isRead: true
    };

    setMessages(prev => [...prev, newMessage]);
    setInputText('');
  };

  const getOwnerMessageCount = (ownerId: string) => messages.filter(m => m.ownerId === ownerId).length;
  const activeOwnersCount = owners.filter(o => getOwnerMessageCount(o.id) > 0).length;
  const emptyOwnersCount = owners.length - activeOwnersCount;

  const filteredOwners = owners.filter(owner => {
    const count = getOwnerMessageCount(owner.id);
    const matchesFilter =
      chatFilter === 'all' ||
      (chatFilter === 'active' && count > 0) ||
      (chatFilter === 'empty' && count === 0);

    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      owner.name.toLowerCase().includes(q) ||
      (owner.mobile || '').includes(q) ||
      messages.some(m => m.ownerId === owner.id && (m.text || '').toLowerCase().includes(q));

    return matchesFilter && matchesSearch;
  });

  const ownerMessages = messages.filter(m => m.ownerId === (selectedOwner?.id || selectedOwnerId));
  const filteredMessages = ownerMessages.filter(msg => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    // در نمای موبایل گفتگو یا برای باغدار، پیام‌ها نیز با کلمه جستجو فیلتر می‌شوند
    if (isFarmer || mobilePanel === 'chat') {
      return (msg.text || '').toLowerCase().includes(q) || (msg.senderName || '').toLowerCase().includes(q);
    }
    return true;
  });

  const expertMessagesCount = ownerMessages.filter(m => m.senderRole !== 'farmer').length;
  const farmerMessagesCount = ownerMessages.filter(m => m.senderRole === 'farmer').length;

  const displayedMessages = isFarmer
    ? filteredMessages.filter(m => {
        if (chatFilter === 'active') return m.senderRole !== 'farmer';
        if (chatFilter === 'empty') return m.senderRole === 'farmer';
        return true;
      })
    : filteredMessages;

  return (
    <div className="space-y-4">
      {/* نوار کنترل منظم با تب‌های هم‌اندازه و ردیف جستجوی جداگانه */}
      <div className="bg-white p-3.5 md:p-4 rounded-3xl border border-gray-100 shadow-sm space-y-3">
        {/* ردیف تب جابجایی موبایل (فهرست باغداران / صفحه گفتگو) */}
        {!isFarmer && (
          <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1.5 rounded-2xl w-full md:hidden text-[11px] font-black">
            <button
              onClick={() => setMobilePanel('owners')}
              className={`w-full min-h-[42px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1.5 text-center ${
                mobilePanel === 'owners' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>باغداران ({owners.length})</span>
            </button>
            <button
              onClick={() => setMobilePanel('chat')}
              className={`w-full min-h-[42px] px-2 py-2 rounded-xl transition flex items-center justify-center gap-1.5 text-center ${
                mobilePanel === 'chat' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span className="truncate">گفتگو ({ownerMessages.length})</span>
            </button>
          </div>
        )}

        {/* ردیف تب‌های فیلتر با عرض یکسان */}
        <div className="grid grid-cols-3 gap-1.5 bg-gray-100 p-1.5 rounded-2xl w-full text-[11px] sm:text-xs font-black">
          {!isFarmer ? (
            <>
              <button
                onClick={() => setChatFilter('all')}
                className={`w-full min-h-[40px] px-2 py-2 rounded-xl transition flex items-center justify-center text-center ${
                  chatFilter === 'all' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                همه ({owners.length})
              </button>
              <button
                onClick={() => setChatFilter('active')}
                className={`w-full min-h-[40px] px-2 py-2 rounded-xl transition flex items-center justify-center text-center ${
                  chatFilter === 'active' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                دارای پیام ({activeOwnersCount})
              </button>
              <button
                onClick={() => setChatFilter('empty')}
                className={`w-full min-h-[40px] px-2 py-2 rounded-xl transition flex items-center justify-center text-center ${
                  chatFilter === 'empty' ? 'bg-amber-600 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                بدون پیام ({emptyOwnersCount})
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setChatFilter('all')}
                className={`w-full min-h-[40px] px-2 py-2 rounded-xl transition flex items-center justify-center text-center ${
                  chatFilter === 'all' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                همه ({ownerMessages.length})
              </button>
              <button
                onClick={() => setChatFilter('active')}
                className={`w-full min-h-[40px] px-2 py-2 rounded-xl transition flex items-center justify-center text-center ${
                  chatFilter === 'active' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                کارشناس ({expertMessagesCount})
              </button>
              <button
                onClick={() => setChatFilter('empty')}
                className={`w-full min-h-[40px] px-2 py-2 rounded-xl transition flex items-center justify-center text-center ${
                  chatFilter === 'empty' ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                پیام‌های من ({farmerMessagesCount})
              </button>
            </>
          )}
        </div>

        {/* ردیف جداگانه جستجو */}
        <div className="relative w-full">
          <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={isFarmer ? 'جستجو در متن پیام‌ها و توصیه‌های مشاوره...' : 'جستجوی نام باغدار، شماره تماس یا متن پیام...'}
            className="w-full bg-gray-50 border border-gray-200 rounded-xl pr-10 pl-4 py-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* بدنه اصلی گفتگو */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-3 min-h-[520px]">
        {/* Owners List Sidebar */}
        {!isFarmer && (
          <div className={`${mobilePanel === 'owners' ? 'flex' : 'hidden md:flex'} border-l border-gray-100 bg-gray-50/50 p-4 flex-col`}>
            <h3 className="font-black text-gray-800 text-sm mb-3 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-700" />
              گفتگو با باغداران
            </h3>

            <div className="space-y-2 overflow-y-auto flex-1">
              {filteredOwners.map(owner => {
                const ownerMsgCount = getOwnerMessageCount(owner.id);
                const isSelected = owner.id === (selectedOwner?.id || selectedOwnerId);

                return (
                  <div
                    key={owner.id}
                    onClick={() => {
                      setSelectedOwnerId(owner.id);
                      setMobilePanel('chat');
                    }}
                    className={`p-3 rounded-2xl cursor-pointer transition flex items-center justify-between ${
                      isSelected ? 'bg-emerald-700 text-white shadow-md' : 'bg-white hover:bg-gray-100 text-gray-800 border border-gray-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {owner.name.slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-xs truncate">{owner.name}</h4>
                        <p className={`text-[10px] font-mono ${isSelected ? 'text-emerald-100' : 'text-gray-400'}`}>{owner.mobile}</p>
                      </div>
                    </div>

                    {ownerMsgCount > 0 && (
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                        isSelected ? 'bg-white text-emerald-800' : 'bg-gray-200 text-gray-700'
                      }`}>
                        {ownerMsgCount}
                      </span>
                    )}
                  </div>
                );
              })}

              {filteredOwners.length === 0 && (
                <div className="py-12 text-center text-gray-400 text-xs font-bold">
                  باغداری با این فیلتر یا جستجو یافت نشد.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Chat Area */}
        <div className={`${isFarmer ? 'md:col-span-3 flex' : mobilePanel === 'chat' ? 'md:col-span-2 flex' : 'hidden md:flex md:col-span-2'} flex-col justify-between p-4 md:p-6 bg-white`}>
          {/* Chat Header */}
          <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-4 gap-2">
            <div className="min-w-0">
              <h3 className="font-black text-gray-800 text-sm sm:text-base truncate">{selectedOwner?.name || 'گفتگو و مشاوره'}</h3>
              <p className="text-xs text-gray-500 font-mono flex items-center gap-1">
                <Phone className="w-3 h-3 text-emerald-600" /> {selectedOwner?.mobile}
              </p>
            </div>

            <span className="text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full whitespace-nowrap shrink-0">
              ارتباط مستقیم
            </span>
          </div>

          {/* Message Bubble Stream */}
          <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 pl-1 my-2 max-h-[380px]">
            {displayedMessages.map(msg => {
              const isMe = msg.senderId === user?.id || (user?.role !== 'farmer' && msg.senderRole !== 'farmer');

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMe ? 'items-start' : 'items-end'}`}
                >
                  <div className={`max-w-[85%] sm:max-w-[80%] rounded-2xl p-3.5 text-xs ${
                    isMe
                      ? 'bg-emerald-800 text-white rounded-tr-sm shadow-sm'
                      : 'bg-gray-100 text-gray-800 rounded-tl-sm border border-gray-200'
                  }`}>
                    <div className="text-[10px] opacity-75 font-bold mb-1">
                      {msg.senderName || (msg.senderRole === 'farmer' ? 'باغدار' : 'کارشناس')}
                    </div>
                    <p className="leading-relaxed font-medium">{msg.text}</p>
                    <div className="text-[9px] opacity-60 text-left mt-1 font-mono flex items-center justify-end gap-1">
                      {msg.createdAt}
                      {isMe && <CheckCheck className="w-3 h-3" />}
                    </div>
                  </div>
                </div>
              );
            })}

            {displayedMessages.length === 0 && (
              <div className="py-20 text-center text-gray-400 text-xs">
                پیامی در این گفتگو ثبت نشده است. می‌توانید اولین پیام را ارسال کنید.
              </div>
            )}
          </div>

          {/* Input Form */}
          <form onSubmit={handleSendMessage} className="pt-4 border-t border-gray-100 flex gap-2">
            <input
              type="text"
              placeholder="پیام یا توصیه خود را بنویسید..."
              className="flex-1 bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
              value={inputText}
              onChange={e => setInputText(e.target.value)}
            />
            <button
              type="submit"
              className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 sm:px-5 py-3 rounded-2xl text-xs font-black shadow-md transition flex items-center gap-1.5 shrink-0"
            >
              <Send className="w-4 h-4" /> ارسال
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
export default ChatTab;
