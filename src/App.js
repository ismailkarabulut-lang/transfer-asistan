import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Volume2, ArrowLeftRight, X } from 'lucide-react';

const App = () => {
  // --- State ---
  const [sourceLanguage, setSourceLanguage] = useState('tr-TR');
  const [targetLanguage, setTargetLanguage] = useState('en-US');
  const [isListening, setIsListening] = useState(false);
  const [transcription, setTranscription] = useState('');
  const [translation, setTranslation] = useState('');
  const [status, setStatus] = useState('Konuşmak için mikrofon butonuna tıklayın');
  const [error, setError] = useState('');
  const [micPermission, setMicPermission] = useState(null);

  // --- Refs ---
  const recognitionRef = useRef(null);
  const synthRef = useRef(window.speechSynthesis);

  // --- Diller & Hızlı Cümleler ---
  const languages = [
    { code: 'tr-TR', name: 'Türkçe', flag: '🇹🇷' },
    { code: 'en-US', name: 'English', flag: '🇬🇧' },
    { code: 'es-ES', name: 'Español', flag: '🇪🇸' },
    { code: 'fr-FR', name: 'Français', flag: '🇫🇷' },
    { code: 'de-DE', name: 'Deutsch', flag: '🇩🇪' },
    { code: 'it-IT', name: 'Italiano', flag: '🇮🇹' },
    { code: 'pt-PT', name: 'Português', flag: '🇵🇹' },
    { code: 'ru-RU', name: 'Русский', flag: '🇷🇺' },
    { code: 'ar-SA', name: 'العربية', flag: '🇸🇦' },
    { code: 'zh-CN', name: '中文', flag: '🇨🇳' },
    { code: 'ja-JP', name: '日本語', flag: '🇯🇵' },
    { code: 'ko-KR', name: '한국어', flag: '🇰🇷' },
  ];

  const quickPhrases = {
    'tr-TR': [
      'Hangi havaalanına gidiyorsunuz?',
      'Bu otele mi gidiyorsunuz?',
      'Kaç bavulunuz var?',
      'Uçuş saatiniz kaçta?',
      'İyi yolculuklar!',
      'Hoş geldiniz!'
    ],
    'en-US': [
      'Which airport are you going to?',
      'Are you going to this hotel?',
      'How many suitcases do you have?',
      'What time is your flight?',
      'Have a safe trip!',
      'Welcome!'
    ]
  };

  // --- Mikrofon izni kontrolü ---
  useEffect(() => {
    const checkMicPermission = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(track => track.stop());
        setMicPermission('granted');
        setError('');
      } catch {
        setMicPermission('denied');
        setError('Mikrofon izni verilmedi. Lütfen tarayıcı ayarlarından mikrofon iznini açın.');
      }
    };
    checkMicPermission();
  }, []);

  // --- Yardımcılar ---
  const getLanguageCode = (fullCode) => fullCode.split('-')[0];

  // --- TTS (hedef dile en uygun sesi seçerek) ---
  const speakText = useCallback((text, lang) => {
    if (!('speechSynthesis' in window) || !text) return;

    const synth = synthRef.current;
    synth.cancel();

    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;        // örn: "tr-TR", "en-US"
    u.rate = 0.9;

    const voices = window.speechSynthesis.getVoices();
    const exact = voices.find(v => v.lang === lang);
    const base = lang.split('-')[0];
    const starts = voices.find(v => v.lang?.startsWith(base));
    if (exact) u.voice = exact;
    else if (starts) u.voice = starts;

    if (!voices.length) {
      const handler = () => {
        window.speechSynthesis.removeEventListener('voiceschanged', handler);
        synth.speak(u);
      };
      window.speechSynthesis.addEventListener('voiceschanged', handler, { once: true });
      window.speechSynthesis.getVoices();
    } else {
      synth.speak(u);
    }
  }, []);

  // --- Çeviri (diller değişince güncellenen) ---
  const translateText = useCallback(async (text) => {
    setTranslation('Çevriliyor...');
    try {
      const sourceLang = getLanguageCode(sourceLanguage); // "tr"
      const targetLang = getLanguageCode(targetLanguage); // "en"

      const response = await fetch(
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`
      );
      if (!response.ok) throw new Error('Çeviri hatası');

      const data = await response.json();
      const translated = data[0][0][0];

      setTranslation(translated);
      setError('');
      speakText(translated, targetLanguage); // "tr-TR"/"en-US" gibi tam kod
    } catch (err) {
      console.error('Translation error:', err);
      setTranslation('Çeviri başarısız oldu. İnternet bağlantınızı kontrol edin.');
      setError('Çeviri hatası oluştu');
    }
  }, [sourceLanguage, targetLanguage, speakText]);

  // --- SpeechRecognition (translateText'e bağımlı) ---
  useEffect(() => {
    if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      setError('Tarayıcınız ses tanımayı desteklemiyor. Lütfen Chrome veya Edge kullanın.');
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognitionRef.current = new SpeechRecognition();
    recognitionRef.current.continuous = false;
    recognitionRef.current.interimResults = false;

    recognitionRef.current.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setTranscription(transcript);
      translateText(transcript); // her dil değişiminde güncel fonksiyon
    };

    recognitionRef.current.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      if (event.error === 'not-allowed') {
        setError('Mikrofon izni verilmedi.');
        setMicPermission('denied');
      } else if (event.error === 'no-speech') {
        setStatus('Konuşma algılanamadı. Tekrar deneyin.');
      } else {
        setError('Ses tanıma hatası: ' + event.error);
      }
      setIsListening(false);
    };

    recognitionRef.current.onend = () => {
      setIsListening(false);
      setStatus('Konuşmak için mikrofon butonuna tıklayın');
    };

    return () => {
      if (recognitionRef.current) recognitionRef.current.stop();
    };
  }, [translateText]);

  // --- Dinlemeyi başlat/durdur ---
  const startListening = () => {
    if (micPermission !== 'granted') {
      setError('Mikrofon izni gerekli. Lütfen tarayıcı ayarlarından izin verin.');
      return;
    }
    if (recognitionRef.current && !isListening) {
      synthRef.current.cancel();
      setTranscription('');
      setTranslation('');
      setError('');

      recognitionRef.current.lang = sourceLanguage; // "tr-TR"
      recognitionRef.current.start();
      setIsListening(true);
      setStatus('Dinleniyor... Konuşun 🎤');
    }
  };

  const stopListening = () => {
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
      setStatus('Konuşmak için mikrofon butonuna tıklayın');
    }
  };

  // --- Diğer yardımcılar ---
  const swapLanguages = () => {
    const temp = sourceLanguage;
    setSourceLanguage(targetLanguage);
    setTargetLanguage(temp);
    setTranscription('');
    setTranslation('');
    synthRef.current.cancel();
  };

  const clearResults = () => {
    setTranscription('');
    setTranslation('');
    setError('');
    synthRef.current.cancel();
  };

  const handleQuickPhrase = (phrase) => {
    setTranscription(phrase);
    translateText(phrase);
  };

  const currentQuickPhrases = quickPhrases[sourceLanguage] || quickPhrases['tr-TR'];

  // --- UI ---
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-6 text-white">
            <h1 className="text-3xl font-bold text-center mb-2">🚐 Transfer Çeviri Asistanı</h1>
            <p className="text-center text-blue-100">Anında Sesli Çeviri</p>
          </div>

          <div className="p-6 bg-gray-50 border-b">
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-sm font-medium text-gray-700 mb-2">Konuştuğunuz Dil</label>
                <select
                  value={sourceLanguage}
                  onChange={(e) => setSourceLanguage(e.target.value)}
                  className="w-full p-3 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
                >
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.flag} {lang.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={swapLanguages}
                className="mt-8 p-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors"
                title="Dilleri değiştir"
              >
                <ArrowLeftRight className="w-6 h-6" />
              </button>

              <div className="flex-1 min-w-[200px]">
                <label className="block text-sm font-medium text-gray-700 mb-2">Çevrilecek Dil</label>
                <select
                  value={targetLanguage}
                  onChange={(e) => setTargetLanguage(e.target.value)}
                  className="w-full p-3 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
                >
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.flag} {lang.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Mikrofon */}
          <div className="p-8 text-center">
            <button
              onClick={isListening ? stopListening : startListening}
              disabled={micPermission === 'denied'}
              className={`relative w-32 h-32 rounded-full shadow-2xl transition-all transform hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
                isListening
                  ? 'bg-red-500 hover:bg-red-600 animate-pulse'
                  : 'bg-gradient-to-br from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700'
              }`}
            >
              {isListening ? <MicOff className="w-16 h-16 text-white mx-auto" /> : <Mic className="w-16 h-16 text-white mx-auto" />}
            </button>
            <p className="mt-4 text-lg font-medium text-gray-700">{status}</p>
            {error && <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>}
          </div>

          {(transcription || translation) && (
            <div className="p-6 space-y-4">
              {transcription && (
                <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-lg">
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-semibold text-blue-900">Söylediğiniz:</span>
                    <button onClick={() => speakText(transcription, sourceLanguage)} className="p-2 hover:bg-blue-100 rounded-lg transition-colors">
                      <Volume2 className="w-5 h-5 text-blue-600" />
                    </button>
                  </div>
                  <p className="text-lg text-gray-800">{transcription}</p>
                </div>
              )}

              {translation && (
                <div className={`border-l-4 p-4 rounded-lg ${error ? 'bg-red-50 border-red-500' : 'bg-green-50 border-green-500'}`}>
                  <div className="flex justify-between items-start mb-2">
                    <span className={`font-semibold ${error ? 'text-red-900' : 'text-green-900'}`}>Çeviri:</span>
                    {!error && (
                      <button onClick={() => speakText(translation, targetLanguage)} className="p-2 hover:bg-green-100 rounded-lg transition-colors">
                        <Volume2 className="w-5 h-5 text-green-600" />
                      </button>
                    )}
                  </div>
                  <p className="text-lg text-gray-800">{translation}</p>
                </div>
              )}

              <button onClick={clearResults} className="w-full p-3 bg-gray-200 hover:bg-gray-300 rounded-lg transition-colors flex items-center justify-center gap-2">
                <X className="w-5 h-5" />
                Temizle
              </button>
            </div>
          )}

          {/* Hızlı Cümleler */}
          <div className="p-6 bg-gray-50 border-t">
            <h3 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">⚡ Hızlı Cümleler</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              { (quickPhrases[sourceLanguage] || quickPhrases['tr-TR']).map((phrase, index) => (
                <button key={index} onClick={() => handleQuickPhrase(phrase)} className="p-3 bg-white hover:bg-blue-50 border border-gray-200 rounded-lg text-left transition-colors text-sm font-medium shadow-sm">
                  {phrase}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 p-3 text-center text-sm text-gray-600 bg-white rounded-lg shadow-md">
          {micPermission === 'granted'
            ? '✅ Mikrofon izni verildi. Konuşmaya başlayabilirsiniz!'
            : '💡 Mikrofon izni vermeyi unutmayın.'}
        </div>
      </div>
    </div>
  );
};

export default App;
