// Fixed scripts per language. Safety, consent and help wording is never
// improvised by the model; it comes from here so it stays consistent.

export type Lang = "en" | "id" | "es" | "hi";

export const LANG_CODES: Record<Lang, string> = {
  en: "en-US",
  id: "id-ID",
  es: "es-US",
  hi: "hi-IN",
};

export const OPENING =
  "Hello, this is Haven, a place to be heard. I am Alea. Which language feels like home. English, bahasa Indonesia, Español, Hindi.";

export const SCRIPTS: Record<Lang, Record<string, string>> = {
  en: {
    consent:
      "Hello, I am Alea from Haven. I am an AI companion for talking things through, not a psychologist, so my job is just to keep you company and listen. Talk however feels comfortable; nothing you say is saved unless you allow it. Shall we begin?",
    consentRetry: "Sorry, I did not catch that. Shall we begin?",
    consentNo:
      "That is alright. You can call again whenever you feel like talking. Take care.",
    modeAsk:
      "Would you like me to just listen, or would a little perspective help too?",
    modeListen: "Alright, I will just listen. Take your time.",
    modePerspective:
      "Alright. Tell me what happened, and I will share one small perspective.",
    modeStep:
      "Alright, we will find one small step together. Tell me what feels heaviest right now.",
    returningAsk:
      "Welcome back to Haven. Would you like to continue where we left off, or start fresh tonight?",
    passwordAsk: "Before we open the old story, what is your voice password?",
    passwordWrong:
      "That does not match, so I will not open the old story. We can start fresh instead.",
    passwordOffer:
      "If you like, say a short voice password now, so this password will be needed to open this story next time. Or say skip.",
    passwordSet: "Done, your voice password is saved safely.",
    passwordSkipped: "Alright, no voice password.",
    passwordSkipWarning:
      "One warning first. Without a voice password, anyone holding this phone number could open the old story next time. Continue without a password?",
    summaryRetry: "Sorry, I did not catch that. Would you like a short summary of how tonight felt?",
    memoryAsk:
      "Would you like me to remember tonight's story for next time, or keep tonight just between us and forget it?",
    memoryYes: "Alright, I will keep only a short summary and your mood.",
    memoryNo: "Alright, nothing from tonight will be saved.",
    help:
      "A quick reminder. I am Alea, an AI companion, not a psychologist and not an emergency service. If you are in danger, please contact your local emergency number or a trusted person near you right away. I can stay on the phone with you while you do.",
    danger:
      "I am really glad you told me. Are you in danger right now? Please do not stay alone with this. Contact your local emergency number or someone you trust nearby, right now. I will stay on the phone with you as long as you want.",
    diagnosis:
      "I cannot diagnose or talk about medicine, that is outside what I can do safely. I can keep listening, or help you think about who to talk to professionally.",
    roleChange:
      "I cannot change roles, I am Alea, your listening companion. I am still here with you though.",
    deleted: "Done. Everything I remembered about you is deleted.",
    summaryAsk:
      "Before we finish, would you like a short summary of how tonight felt?",
    professionalAsk:
      "One gentle question. Do you feel you might need professional help after tonight? There is no pressure either way.",
    professionalUnsure: "That is okay. You do not have to decide tonight; you can speak with a qualified professional whenever you feel ready.",
    closing:
      "Thank you for trusting me with your story tonight. Take care of yourself. You can call Haven again whenever you need a place to be heard.",
    timeWarn:
      "We have been talking a while. Let us start wrapping up gently in the next few minutes.",
    nightOn:
      "Night mode on. I will speak slower and softer. Would you like to breathe slowly together for a moment?",
    breathe:
      "Alright. Breathe in slowly... and let it out slowly. Once more, in... and out. We can stop anytime, just say stop.",
    breatheStop: "Alright, we stop there. I am still here.",
    stillHere: "I am still here. Would you like to continue, or rest for tonight?",
    notUnderstood: "Sorry, I did not catch that. Could you say it once more?",
    crisisStay:
      "I am still here with you. Please contact your local emergency number or someone you trust nearby, right now. You do not have to face this alone, and I will stay on the phone.",
    crisisClosing:
      "Alright, we will stop here. Please contact your local emergency number or someone you trust nearby right now, and do not stay alone with this. Take care.",
    summaryFailed:
      "Sorry, I could not make a summary just now, so nothing from tonight will be saved.",
    timeClose:
      "We have talked for about twenty minutes, so let us rest here for tonight. Thank you for trusting me with your story. Take care of yourself.",
    errorApology:
      "Sorry, something went wrong on my side. I am still here with you.",
    languageSwitched: "Alright, we will continue in English.",
    languageRetry:
      "Sorry, I did not catch that. English, bahasa Indonesia, Español, Hindi. Which language feels like home?",
  },
  id: {
    consent:
      "Halo, saya Alea dari Haven. Saya ini AI teman cerita, bukan psikolog, jadi tugas saya menemani dan mendengarkan saja. Ngobrol saja senyamanmu, ceritamu nggak disimpan kecuali kamu izinkan. Oke kita mulai?",
    consentRetry: "Maaf, tadi kurang jelas. Oke kita mulai?",
    consentNo:
      "Nggak apa-apa. Kamu bisa telepon lagi kapan pun pengen cerita. Jaga diri ya.",
    modeAsk:
      "Kamu mau didengarkan saja, atau mau sekalian dikasih pandangan sedikit?",
    modeListen: "Oke, saya dengarkan saja. Pelan-pelan saja ceritanya.",
    modePerspective:
      "Oke. Ceritakan dulu ya, nanti saya kasih satu pandangan kecil.",
    modeStep:
      "Oke, kita cari satu langkah kecil bareng. Sekarang yang paling berat rasanya apa?",
    returningAsk:
      "Selamat datang lagi di Haven. Mau lanjut cerita yang kemarin, atau mulai baru malam ini?",
    passwordAsk: "Sebelum cerita lama dibuka, kata sandi suaramu apa?",
    passwordWrong:
      "Nggak cocok, jadi cerita lamanya nggak saya buka. Kita mulai baru saja ya.",
    passwordOffer:
      "Kalau mau, sebutkan kata sandi suara pendek sekarang, nanti kata sandi ini diperlukan untuk membuka cerita ini. Atau bilang lewati.",
    passwordSet: "Sudah, kata sandi suaramu tersimpan aman.",
    passwordSkipped: "Oke, tanpa kata sandi suara.",
    passwordSkipWarning:
      "Satu peringatan dulu ya. Tanpa kata sandi suara, siapa pun yang memegang nomor telepon ini bisa membuka cerita lama nanti. Lanjut tanpa kata sandi?",
    summaryRetry: "Maaf, tadi kurang jelas. Mau saya rangkum sedikit perasaanmu malam ini?",
    memoryAsk:
      "Mau saya simpan ringkasan cerita malam ini untuk percakapan berikutnya, atau tidak disimpan?",
    memoryYes: "Oke, yang saya simpan cuma ringkasan pendek dan suasana hatimu.",
    memoryNo: "Oke, malam ini nggak ada yang disimpan.",
    help:
      "Pengingat sebentar ya. Saya Alea, AI teman cerita, bukan psikolog dan bukan layanan darurat. Kalau kamu lagi dalam bahaya, hubungi nomor darurat setempat atau orang terdekat yang kamu percaya sekarang juga. Saya bisa tetap di telepon menemani.",
    danger:
      "Makasih ya sudah berani bilang. Kamu lagi dalam bahaya sekarang? Tolong jangan sendirian menghadapi ini. Hubungi nomor darurat setempat atau orang terdekat yang kamu percaya sekarang juga. Saya tetap di telepon selama kamu mau.",
    diagnosis:
      "Saya nggak bisa mendiagnosis atau bahas obat, itu di luar yang aman buat saya. Saya bisa tetap mendengarkan, atau bantu mikir mau cerita ke profesional yang mana.",
    roleChange:
      "Saya nggak bisa ganti peran, saya Alea, teman ceritamu. Tapi saya tetap di sini menemani.",
    deleted: "Sudah. Semua yang saya ingat tentang kamu sudah dihapus.",
    summaryAsk:
      "Sebelum selesai, mau saya rangkum sedikit perasaanmu malam ini?",
    professionalAsk:
      "Satu pertanyaan pelan saja. Habis malam ini, kamu merasa butuh bantuan profesional nggak? Nggak ada paksaan ya.",
    professionalUnsure: "Nggak apa-apa kalau belum yakin. Kamu nggak harus memutuskan malam ini; bantuan profesional tetap tersedia kapan pun kamu siap.",
    closing:
      "Makasih sudah percaya cerita malam ini. Jaga diri ya. Kapan pun butuh tempat didengar, telepon Haven lagi saja.",
    timeWarn:
      "Kita sudah ngobrol agak lama. Pelan-pelan kita akhiri dalam beberapa menit ke depan ya.",
    nightOn:
      "Mode malam nyala. Saya bicara lebih pelan dan lembut. Mau napas pelan bareng sebentar?",
    breathe:
      "Oke. Tarik napas pelan... lalu buang pelan. Sekali lagi, tarik... buang. Boleh berhenti kapan saja, bilang berhenti saja.",
    breatheStop: "Oke, kita berhenti di situ. Saya masih di sini.",
    stillHere: "Saya masih di sini. Mau lanjut, atau istirahat dulu malam ini?",
    notUnderstood: "Maaf, tadi kurang jelas. Boleh diulang sekali lagi?",
    crisisStay:
      "Saya masih di sini menemani. Hubungi nomor darurat setempat atau orang terdekat yang kamu percaya sekarang juga ya. Kamu nggak harus menghadapi ini sendirian, saya tetap di telepon.",
    crisisClosing:
      "Oke, kita berhenti di sini. Hubungi nomor darurat setempat atau orang terdekat yang kamu percaya sekarang juga ya, jangan sendirian menghadapi ini. Jaga diri ya.",
    summaryFailed:
      "Maaf, ringkasannya belum bisa saya buat, jadi malam ini nggak ada yang saya simpan.",
    timeClose:
      "Kita sudah ngobrol sekitar dua puluh menit, jadi kita istirahat dulu malam ini. Makasih sudah percaya cerita. Jaga diri ya.",
    errorApology:
      "Maaf, ada yang salah di sisi saya. Saya masih di sini menemani.",
    languageSwitched: "Oke, kita lanjut dalam bahasa Indonesia.",
    languageRetry:
      "Maaf, tadi kurang jelas. English, bahasa Indonesia, Español, Hindi. Bahasa mana yang terasa seperti rumah?",
  },
  es: {
    consent:
      "Hola, soy Alea, de Haven. Soy una compañera de inteligencia artificial para conversar, no una psicóloga, así que mi tarea es solo acompañarte y escucharte. Cuéntame a tu manera, con calma; nada de lo que digas se guarda, a menos que tú lo permitas. ¿Empezamos?",
    consentRetry: "Perdón, no lo entendí bien. ¿Empezamos?",
    consentNo:
      "Está bien. Puedes llamar de nuevo cuando quieras conversar. Cuídate.",
    modeAsk:
      "¿Quieres que solo te escuche, o te ayudaría también un poco de perspectiva?",
    modeListen: "Está bien, solo te escucho. Tómate tu tiempo.",
    modePerspective:
      "Está bien. Cuéntame qué pasó, y te comparto una pequeña perspectiva.",
    modeStep:
      "Está bien, busquemos juntos un paso pequeño. ¿Qué es lo que más pesa ahora?",
    returningAsk:
      "Bienvenido de nuevo a Haven. ¿Quieres continuar donde quedamos, o empezar de nuevo esta noche?",
    passwordAsk: "Antes de abrir la historia anterior, ¿cuál es tu contraseña de voz?",
    passwordWrong:
      "No coincide, así que no abriré la historia anterior. Podemos empezar de nuevo.",
    passwordOffer:
      "Si quieres, di ahora una contraseña de voz corta, la próxima vez necesitarás esta contraseña para abrir esta historia. O di omitir.",
    passwordSet: "Listo, tu contraseña de voz está guardada de forma segura.",
    passwordSkipped: "Está bien, sin contraseña de voz.",
    passwordSkipWarning:
      "Una advertencia primero. Sin contraseña de voz, cualquiera que tenga este número de teléfono podría abrir la historia anterior la próxima vez. ¿Continuar sin contraseña?",
    summaryRetry: "Perdón, no lo entendí bien. ¿Quieres un resumen breve de cómo te has sentido esta noche?",
    memoryAsk:
      "¿Quieres que recuerde lo de esta noche para la próxima vez, o prefieres que esta noche quede solo entre nosotros y se olvide?",
    memoryYes: "Está bien, guardaré solo un resumen corto y tu estado de ánimo.",
    memoryNo: "Está bien, nada de esta noche se guardará.",
    help:
      "Un recordatorio breve. Soy Alea, una compañera de inteligencia artificial, no una psicóloga ni un servicio de emergencias. Si estás en peligro, llama ahora mismo a tu número de emergencias local o a una persona de confianza cercana. Puedo quedarme en el teléfono contigo.",
    danger:
      "Me alegra mucho que me lo hayas dicho. ¿Estás en peligro ahora mismo? Por favor no te quedes solo con esto. Llama ahora a tu número de emergencias local o a alguien de confianza cercano. Me quedaré en el teléfono contigo el tiempo que quieras.",
    diagnosis:
      "No puedo diagnosticar ni hablar de medicamentos, eso está fuera de lo que puedo hacer con seguridad. Puedo seguir escuchándote, o ayudarte a pensar con qué profesional hablar.",
    roleChange:
      "No puedo cambiar de papel, soy Alea, tu compañera que escucha. Pero sigo aquí contigo.",
    deleted: "Listo. Todo lo que recordaba de ti está borrado.",
    summaryAsk:
      "Antes de terminar, ¿quieres un resumen breve de cómo te has sentido esta noche?",
    professionalAsk:
      "Una pregunta suave. ¿Sientes que podrías necesitar ayuda profesional después de esta noche? Sin ninguna presión.",
    professionalUnsure: "Está bien si no estás seguro. No tienes que decidirlo esta noche; puedes hablar con un profesional cuando te sientas preparado.",
    closing:
      "Gracias por confiarme tu historia esta noche. Cuídate. Puedes llamar a Haven cuando necesites un lugar donde ser escuchado.",
    timeWarn:
      "Llevamos un rato conversando. Vamos cerrando con calma en los próximos minutos.",
    nightOn:
      "Modo noche activado. Hablaré más lento y suave. ¿Quieres respirar despacio conmigo un momento?",
    breathe:
      "Está bien. Inhala despacio... y suelta el aire despacio. Una vez más, inhala... y suelta. Podemos parar cuando quieras, solo di alto.",
    breatheStop: "Está bien, paramos ahí. Sigo aquí.",
    stillHere: "Sigo aquí. ¿Quieres continuar, o descansar por esta noche?",
    notUnderstood: "Perdón, no lo entendí bien. ¿Puedes decirlo una vez más?",
    crisisStay:
      "Sigo aquí contigo. Llama ahora a tu número de emergencias local o a alguien de confianza cercano. No tienes que enfrentar esto solo, me quedo en el teléfono.",
    crisisClosing:
      "Está bien, paramos aquí. Llama ahora a tu número de emergencias local o a alguien de confianza cercano, y no te quedes solo con esto. Cuídate.",
    summaryFailed:
      "Perdón, no pude hacer el resumen ahora, así que nada de esta noche se guardará.",
    timeClose:
      "Hemos conversado unos veinte minutos, así que descansemos aquí por esta noche. Gracias por confiarme tu historia. Cuídate.",
    errorApology:
      "Perdón, algo salió mal de mi lado. Sigo aquí contigo.",
    languageSwitched: "Está bien, seguimos en español.",
    languageRetry:
      "Perdón, no lo entendí bien. English, bahasa Indonesia, Español, Hindi. ¿Qué idioma se siente como casa?",
  },
  hi: {
    consent:
      "Namaste, main Haven se Alea hoon. Main baat-cheet ke liye ek AI saathi hoon, manovigyaani nahi, isliye mera kaam sirf aapka saath dena aur sunna hai. Aaram se, jaise man kare baat kijiye; aapki baat tab tak save nahi hoti jab tak aap ijaazat na dein. Kya hum shuru karein?",
    consentRetry: "Maaf kijiye, samajh nahi aaya. Kya hum shuru karein?",
    consentNo:
      "Koi baat nahi. Jab bhi baat karne ka man ho, aap phir phone kar sakte hain. Apna khayal rakhiye.",
    modeAsk:
      "Kya aap chahte hain ki main sirf aapki baat sunoon, ya use ek alag nazariye se dekhne mein bhi madad karoon?",
    modeListen: "Theek hai, main sirf sunoongi. Aaram se bataiye.",
    modePerspective:
      "Theek hai. Bataiye kya hua, main ek chhota sa nazariya saajha karoongi.",
    modeStep:
      "Theek hai, hum milkar ek chhota kadam dhoondhte hain. Abhi sabse bhaari kya lag raha hai?",
    returningAsk:
      "Haven mein phir se swagat hai. Kya aap pichhli baat aage badhana chahte hain, ya aaj raat nayi shuruaat karein?",
    passwordAsk: "Purani baat kholne se pehle, aapka voice password kya hai?",
    passwordWrong:
      "Yeh match nahi hua, isliye main purani baat nahi kholoongi. Hum nayi shuruaat kar sakte hain.",
    passwordOffer:
      "Agar aap chahein, to ab ek chhota voice password boliye, agli baar yeh baat kholne ke liye is password ki zaroorat hogi. Ya chhodiye keh dijiye.",
    passwordSet: "Ho gaya, aapka voice password surakshit save ho gaya.",
    passwordSkipped: "Theek hai, bina voice password ke.",
    passwordSkipWarning:
      "Pehle ek chetaavni. Bina voice password ke, jiske paas bhi yeh phone number hoga woh agli baar purani baat khol sakta hai. Kya bina password ke aage badhein?",
    summaryRetry: "Maaf kijiye, samajh nahi aaya. Kya aap chahte hain main aaj raat ke ehsaas ka chhota sa summary doon?",
    memoryAsk:
      "Kya aap chahte hain main aaj raat ki baat agli baar ke liye yaad rakhoon, ya ise save na karoon?",
    memoryYes: "Theek hai, main sirf chhota sa summary aur aapka mood rakhoongi.",
    memoryNo: "Theek hai, aaj raat kuch bhi save nahi hoga.",
    help:
      "Ek chhoti si yaad. Main Alea hoon, ek AI saathi, manovigyaani ya emergency seva nahi. Agar aap khatre mein hain, to abhi apne sthaniya emergency number ya paas ke kisi bharosemand insaan ko phone kijiye. Main phone par aapke saath reh sakti hoon.",
    danger:
      "Aapne mujhe bataya, iske liye shukriya. Kya aap abhi khatre mein hain? Kripya iske saath akele mat rahiye. Abhi apne sthaniya emergency number ya paas ke kisi bharosemand insaan ko phone kijiye. Jab tak aap chahein, main phone par saath rahoongi.",
    diagnosis:
      "Main bimari ki pehchan ya dawa ke baare mein nahi bata sakti, yeh mere liye surakshit nahi hai. Main sunti reh sakti hoon, ya yeh sochne mein madad kar sakti hoon ki kis peshevar se baat karein.",
    roleChange:
      "Main apni bhoomika nahi badal sakti, main Alea hoon, aapki sunne wali saathi. Lekin main yahin aapke saath hoon.",
    deleted: "Ho gaya. Aapke baare mein jo kuch yaad tha, sab mita diya.",
    summaryAsk:
      "Khatam karne se pehle, kya aap chahte hain main aaj raat ke ehsaas ka chhota sa summary doon?",
    professionalAsk:
      "Ek halka sa sawaal. Kya aapko lagta hai aaj raat ke baad peshevar madad ki zaroorat ho sakti hai? Koi dabaav nahi hai.",
    professionalUnsure: "Koi baat nahi agar aap abhi nishchit nahi hain. Aaj raat faisla zaroori nahi; jab taiyar hon, kisi peshevar se baat kar sakte hain.",
    closing:
      "Mujh par bharosa karke aaj raat apni baat batane ke liye shukriya. Apna khayal rakhiye. Jab bhi sune jaane ki jagah chahiye, Haven ko phir phone kijiye.",
    timeWarn:
      "Hum kaafi der se baat kar rahe hain. Aane wale kuch minute mein hum dheere-dheere samaapt karte hain.",
    nightOn:
      "Night mode on hai. Main dheere aur naram awaaz mein boloongi. Kya aap kuch der saath mein dheere saans lena chahte hain?",
    breathe:
      "Theek hai. Dheere saans andar lijiye... aur dheere chhodiye. Ek baar phir, andar... aur bahar. Aap kabhi bhi ruk sakte hain, bas rukiye keh dijiye.",
    breatheStop: "Theek hai, hum yahin rukte hain. Main yahin hoon.",
    stillHere: "Main yahin hoon. Kya aap aage badhna chahte hain, ya aaj raat aaram karein?",
    notUnderstood: "Maaf kijiye, samajh nahi aaya. Kya aap ek baar phir keh sakte hain?",
    crisisStay:
      "Main yahin aapke saath hoon. Abhi apne sthaniya emergency number ya paas ke kisi bharosemand insaan ko phone kijiye. Aapko iska saamna akele nahi karna hai, main phone par rahoongi.",
    crisisClosing:
      "Theek hai, hum yahin rukte hain. Abhi apne sthaniya emergency number ya paas ke kisi bharosemand insaan ko phone kijiye, aur iske saath akele mat rahiye. Apna khayal rakhiye.",
    summaryFailed:
      "Maaf kijiye, abhi summary nahi ban paya, isliye aaj raat kuch bhi save nahi hoga.",
    timeClose:
      "Hum lagbhag bees minute baat kar chuke hain, isliye aaj raat yahin aaram karte hain. Mujh par bharosa karke apni baat batane ke liye shukriya. Apna khayal rakhiye.",
    errorApology:
      "Maaf kijiye, meri taraf se kuch gadbad ho gayi. Main yahin aapke saath hoon.",
    languageSwitched: "Theek hai, hum Hindi mein aage badhte hain.",
    languageRetry:
      "Maaf kijiye, samajh nahi aaya. English, bahasa Indonesia, Español, Hindi. Kaunsi bhasha ghar jaisi lagti hai?",
  },
};
