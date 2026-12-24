// Clean key-based Arabic / French translation module (no MutationObserver or regex lookbehind).
'use strict';

window.I18N = (function () {
  const STRINGS = {
    ar: {
      // Brand & nav
      yearsBadge: 'سنة خبرة',
      tagline: 'رحلتك تبدأ من هنا',
      footerCall: 'للحجز والاستفسار',
      langToggle: 'Français',
      tabBook: 'الطيران',
      tabHotels: 'الفنادق',
      hotelsSoon: 'حجز الفنادق: قريباً.',
      tabTrack: 'تتبع حجزي',

      // Search
      tripRT: 'ذهاب وعودة',
      tripOW: 'ذهاب فقط',
      tripMC: 'متعددة الوجهات',
      from: 'من',
      to: 'إلى',
      depDate: 'تاريخ الذهاب',
      retDate: 'تاريخ العودة',
      addLeg: '+ إضافة وجهة',
      removeLeg: 'حذف',
      adults: 'بالغون',
      children: 'أطفال (2 إلى 11)',
      infants: 'رضّع (أقل من سنتين)',
      search: 'بحث',
      bookNow: 'احجز',
      allAirlines: 'كل الشركات',
      noFlights: 'لا توجد رحلات لهذا البحث.',
      editSearch: 'تعديل البحث',
      calCompare: 'اختر الأيام حسب السعر',
      calEmpty: 'لا توجد أسعار لأيام أخرى.',
      calDays: 'أحد إثن ثلا أرب خمي جمع سبت',
      promoLabel: 'كود التخفيض (اختياري)',
      promoApply: 'تطبيق الكود',
      scanTooBig: 'حجم ملفات الجوازات كبير. أرسل صوراً بدل ملفات PDF.',
      promoOk: 'تم التخفيض:',
      calGo: 'يوم الذهاب',
      calBack: 'يوم العودة',
      calShow: 'عرض الرحلات والمواقيت',
      calNote: 'أسعار تقريبية بالدينار لكل اتجاه، لمسافر بالغ واحد. السعر النهائي يظهر مع الرحلات.',
      resultsTitle: 'نتائج البحث',
      currency: 'دج',
      back: '→ رجوع',

      // Validation messages (client)
      errPickCity: 'اختر المدينة من الاقتراحات',
      errSameCity: 'اختر مدينتين مختلفتين في كل رحلة',
      errDatesOrder: 'تواريخ الرحلات يجب أن تكون بالترتيب',
      errInfantRatio: 'رضيع واحد لكل بالغ على الأكثر',
      errMaxSeats: 'الحد الأقصى 9 مقاعد',
      errFileSize: 'الملف أكبر من 4 ميغا',
      errNetwork: 'تعذر الاتصال، أعد المحاولة',
      errBadResponse: 'استجابة غير متوقعة من الخادم، أعد المحاولة',

      // Checkout
      traveler: 'مسافر',
      typeAdult: 'بالغ',
      typeChild: 'طفل',
      typeInfant: 'رضيع',
      title: 'الصفة',
      gender: 'الجنس',
      male: 'ذكر',
      female: 'أنثى',
      firstName: 'الاسم (لاتيني)',
      lastName: 'اللقب (لاتيني)',
      dob: 'تاريخ الميلاد',
      nationality: 'الجنسية (رمز ISO من حرفين)',
      passportNo: 'رقم جواز السفر',
      passportExp: 'انتهاء الجواز',
      passportScan: 'صورة الجواز (تشترطها شركة الطيران لهذه الرحلة)',
      passportScanOpt: 'صورة الجواز (اختيارية، ويُستحسن إرفاقها)',
      passportHint: 'بعض الدول تشترط صلاحية الجواز 6 أشهر على الأقل بعد تاريخ السفر.',
      contactHeading: 'للتواصل',
      email: 'البريد الإلكتروني',
      phone: 'الهاتف',
      municipality: 'البلدية',
      codHeading: 'الدفع عند الاستلام',
      codNote1: 'تدفع',
      codNote2: 'عند استلام التذكرة. تُؤكد التذكرة بعد استلام المبلغ.',
      deliveryAddress: 'عنوان التوصيل',
      submitOrder: 'إرسال الطلب',
      confirmNames: 'أؤكد أن الأسماء وتواريخ الميلاد وأرقام الجوازات مطابقة تماماً لجوازات السفر، وأتحمل مسؤولية أي خطأ.',
      orderReceived: 'وصلنا طلبك',
      optionCreated: 'تم إنشاء حجز أولي غير مؤكد.',
      orderNextStepsOption:
        'سنتصل بك لتأكيد طلبك قبل إصدار التذكرة، وتدفع عند الاستلام. السعر ثابت ما دام الحجز الأولي سارياً، ويُلغى الحجز إذا انتهت مهلته قبل الدفع.',
      orderNextSteps:
        'سنتصل بك لتأكيد طلبك قبل إصدار التذكرة، وتدفع عند الاستلام. التذكرة لا تُؤكد قبل استلام المبلغ.',
      passportWarn:
        'تنبيه: صلاحية أحد جوازات السفر أقل من 6 أشهر بعد نهاية الرحلة. تأكد من شروط دولة الوجهة.',
      priceUpdatedNotice: 'تم تحديث السعر من السعر السابق:',
      newSearch: 'بحث جديد',

      // Track & requests
      trackHeading: 'تتبع طلبك',
      orderIdLabel: 'رقم الطلب',
      trackBtn: 'عرض الحالة',
      statusReceived: 'تم استلام الطلب',
      statusConfirmed: 'تم تأكيد الدفع',
      statusIssued: 'تم إصدار التذكرة',
      statusCancelled: 'ملغى',
      orderDate: 'تاريخ الطلب',
      orderStatus: 'الحالة',
      requestHeading: 'إرسال طلب حول هذا الحجز',
      requestType: 'نوع الطلب',
      reqChange: 'تغيير تاريخ',
      reqCancel: 'إلغاء',
      reqRefund: 'استرجاع',
      reqOther: 'آخر',
      requestNote: 'ملاحظات (اختياري، ومطلوب لخيار "آخر")',
      sendRequest: 'إرسال الطلب',
      quotePay: 'المبلغ المطلوب دفعه',
      quoteRefund: 'المبلغ الذي سيُرد لك',
      quoteAgree: 'قرأت كل الشروط وأوافق عليها',
      quoteAccept: 'أوافق',
      quoteDecline: 'أرفض',
      quoteAccepted: 'تمت موافقتك، بانتظار تسجيل المبلغ',
      quoteSettled: 'تم تسجيل المبلغ، جارٍ التنفيذ',
      quoteMustAgree: 'يجب الموافقة على الشروط أولاً',
      reqRejected: 'مرفوض',
      requestSent: 'تم إرسال طلبك بنجاح، سنتصل بك قريباً.',
      previousRequests: 'طلباتك السابقة',
      reqDone: 'تمت المعالجة',
      reqPending: 'قيد المراجعة',
      trackNotFound: 'لم نجد طلباً بهذه البيانات',
    },

    en: {
      yearsBadge: "years of experience",
      tagline: "Your journey starts here",
      footerCall: "Booking and enquiries",
      langToggle: "EN",
      tabBook: "Flights",
      tabHotels: "Hotels",
      hotelsSoon: "Hotel booking: coming soon.",
      tabTrack: "Track my booking",
      tripRT: "Round trip",
      tripOW: "One way",
      tripMC: "Multi-city",
      from: "From",
      to: "To",
      depDate: "Departure date",
      retDate: "Return date",
      addLeg: "+ Add a destination",
      removeLeg: "Remove",
      adults: "Adults",
      children: "Children (2 to 11)",
      infants: "Infants (under 2)",
      search: "Search",
      bookNow: "Book",
      allAirlines: "All airlines",
      noFlights: "No flights for this search.",
      editSearch: "Edit search",
      calCompare: "Pick days by price",
      calEmpty: "No prices for other days.",
      calDays: "Sun Mon Tue Wed Thu Fri Sat",
      promoLabel: "Promo code (optional)",
      promoApply: "Apply",
      scanTooBig: "Files are too large. Send photos rather than PDFs.",
      promoOk: "Discount applied:",
      calGo: "Outbound day",
      calBack: "Return day",
      calShow: "See flights and times",
      calNote: "Indicative prices in DZD per direction, one adult. The final price is shown with the flights.",
      resultsTitle: "Results",
      currency: "DZD",
      back: "← Back",
      errPickCity: "Choose the city from the list",
      errSameCity: "Choose two different cities for each flight",
      errDatesOrder: "Flight dates must be in order",
      errInfantRatio: "One infant per adult at most",
      errMaxSeats: "9 seats maximum",
      errFileSize: "The file is larger than 4 MB",
      errNetwork: "Connection failed, please try again",
      errBadResponse: "Unexpected server response, please try again",
      traveler: "Traveller",
      typeAdult: "Adult",
      typeChild: "Child",
      typeInfant: "Infant",
      title: "Title",
      gender: "Gender",
      male: "Male",
      female: "Female",
      firstName: "First name (Latin letters)",
      lastName: "Last name (Latin letters)",
      dob: "Date of birth",
      nationality: "Nationality (2-letter ISO code)",
      passportNo: "Passport number",
      passportExp: "Passport expiry date",
      passportScan: "Passport photo (required by the airline for this flight)",
      passportScanOpt: "Passport photo (optional, but recommended)",
      passportHint: "Some countries require a passport valid at least 6 months after travel.",
      contactHeading: "Contact",
      email: "Email",
      phone: "Phone",
      municipality: "Town",
      codHeading: "Payment on delivery",
      codNote1: "You pay",
      codNote2: "when you receive the ticket. It is confirmed once payment is received.",
      deliveryAddress: "Delivery address",
      submitOrder: "Send request",
      confirmNames: "I confirm that names, dates of birth and passport numbers match the passports exactly and I accept responsibility for any error.",
      orderReceived: "Request received:",
      optionCreated: "An unconfirmed option booking has been created.",
      orderNextStepsOption: "We will call you to confirm before issuing the ticket. You pay on delivery. The price is held while the option is valid; it is cancelled if it expires before payment.",
      orderNextSteps: "We will call you to confirm before issuing the ticket. You pay on delivery. The ticket is not confirmed before payment.",
      passportWarn: "Warning: a passport expires less than 6 months after the return. Check the destination’s rules.",
      priceUpdatedNotice: "Price updated from the initial price:",
      newSearch: "New search",
      trackHeading: "Track my request",
      orderIdLabel: "Request number",
      trackBtn: "Show status",
      statusReceived: "Request received",
      statusConfirmed: "Payment confirmed",
      statusIssued: "Ticket issued",
      statusCancelled: "Cancelled",
      orderDate: "Request date",
      orderStatus: "Status",
      requestHeading: "Send a request about this booking",
      requestType: "Request type",
      reqChange: "Date change",
      reqCancel: "Cancellation",
      reqRefund: "Refund",
      reqOther: "Other",
      requestNote: "Note (optional, required for “Other”)",
      sendRequest: "Send request",
      quotePay: "Amount to pay",
      quoteRefund: "Amount to be refunded to you",
      quoteAgree: "I have read and accept all the conditions",
      quoteAccept: "Accept",
      quoteDecline: "Decline",
      quoteAccepted: "Agreement recorded, awaiting payment",
      quoteSettled: "Payment recorded, processing",
      quoteMustAgree: "You must accept the conditions first",
      reqRejected: "Declined",
      requestSent: "Your request has been sent, we will contact you soon.",
      previousRequests: "Your previous requests",
      reqDone: "Done",
      reqPending: "In progress",
      trackNotFound: "No request found with these details",
    },
    fr: {
      // Brand & nav
      yearsBadge: 'ans d’expérience',
      tagline: 'Votre voyage commence ici',
      footerCall: 'Réservation et renseignements',
      langToggle: 'العربية',
      tabBook: 'Vols',
      tabHotels: 'Hôtels',
      hotelsSoon: 'Réservation d’hôtels : bientôt disponible.',
      tabTrack: 'Suivre ma réservation',

      // Search
      tripRT: 'Aller-retour',
      tripOW: 'Aller simple',
      tripMC: 'Multi-destinations',
      from: 'De',
      to: 'À',
      depDate: 'Date de départ',
      retDate: 'Date de retour',
      addLeg: '+ Ajouter une destination',
      removeLeg: 'Supprimer',
      adults: 'Adultes',
      children: 'Enfants (2 à 11 ans)',
      infants: 'Bébés (moins de 2 ans)',
      search: 'Rechercher',
      bookNow: 'Réserver',
      allAirlines: 'Toutes les compagnies',
      noFlights: 'Aucun vol pour cette recherche.',
      editSearch: 'Modifier la recherche',
      calCompare: 'Choisir les jours selon le prix',
      calEmpty: 'Aucun prix pour d’autres jours.',
      calDays: 'Dim Lun Mar Mer Jeu Ven Sam',
      promoLabel: 'Code promo (facultatif)',
      promoApply: 'Appliquer',
      scanTooBig: 'Fichiers trop lourds. Envoyez des photos plutôt que des PDF.',
      promoOk: 'Remise appliquée :',
      calGo: 'Jour aller',
      calBack: 'Jour retour',
      calShow: 'Voir les vols et horaires',
      calNote: 'Prix indicatifs en DA par sens, pour un adulte. Le prix final s’affiche avec les vols.',
      resultsTitle: 'Résultats',
      currency: 'DA',
      back: '← Retour',

      // Validation messages (client)
      errPickCity: 'Choisissez la ville dans la liste',
      errSameCity: 'Choisissez deux villes différentes pour chaque vol',
      errDatesOrder: 'Les dates des vols doivent se suivre',
      errInfantRatio: 'Un seul bébé par adulte au maximum',
      errMaxSeats: '9 places au maximum',
      errFileSize: 'Le fichier dépasse 4 Mo',
      errNetwork: 'Connexion impossible, réessayez',
      errBadResponse: 'Réponse inattendue du serveur, réessayez',

      // Checkout
      traveler: 'Voyageur',
      typeAdult: 'Adulte',
      typeChild: 'Enfant',
      typeInfant: 'Bébé',
      title: 'Civilité',
      gender: 'Sexe',
      male: 'Homme',
      female: 'Femme',
      firstName: 'Prénom (latin)',
      lastName: 'Nom (latin)',
      dob: 'Date de naissance',
      nationality: 'Nationalité (code ISO 2 lettres)',
      passportNo: 'Numéro de passeport',
      passportExp: 'Expiration du passeport',
      passportScan: 'Photo du passeport (exigée par la compagnie pour ce vol)',
      passportScanOpt: 'Photo du passeport (facultative, mais recommandée)',
      passportHint: 'Certains pays exigent un passeport valable au moins 6 mois après le voyage.',
      contactHeading: 'Contact',
      email: 'E-mail',
      phone: 'Téléphone',
      municipality: 'Commune',
      codHeading: 'Paiement à la réception',
      codNote1: 'Vous payez',
      codNote2: 'à la réception du billet. Il est confirmé après réception du paiement.',
      deliveryAddress: 'Adresse de livraison',
      submitOrder: 'Envoyer la demande',
      confirmNames: "Je confirme que les noms, dates de naissance et numéros de passeport sont strictement conformes aux passeports et j'assume toute erreur.",
      orderReceived: 'Demande reçue :',
      optionCreated: 'Une réservation en option, non confirmée, a été créée.',
      orderNextStepsOption:
        'Nous vous appellerons pour confirmer avant d’émettre le billet. Vous paierez à la réception. Le prix reste inchangé tant que l’option est valable ; elle est annulée si elle expire avant le paiement.',
      orderNextSteps:
        'Nous vous appellerons pour confirmer avant d’émettre le billet. Vous paierez à la réception. Le billet n’est pas confirmé avant le paiement.',
      passportWarn:
        'Attention : un passeport expire dans moins de 6 mois après le retour. Vérifiez les conditions du pays de destination.',
      priceUpdatedNotice: 'Prix mis à jour par rapport au prix initial :',
      newSearch: 'Nouvelle recherche',

      // Track & requests
      trackHeading: 'Suivre ma demande',
      orderIdLabel: 'Numéro de demande',
      trackBtn: 'Afficher le statut',
      statusReceived: 'Demande reçue',
      statusConfirmed: 'Paiement confirmé',
      statusIssued: 'Billet émis',
      statusCancelled: 'Annulée',
      orderDate: 'Date de demande',
      orderStatus: 'Statut',
      requestHeading: 'Envoyer une demande sur ce dossier',
      requestType: 'Type de demande',
      reqChange: 'Changement de date',
      reqCancel: 'Annulation',
      reqRefund: 'Remboursement',
      reqOther: 'Autre',
      requestNote: 'Remarque (facultative, requise pour « Autre »)',
      sendRequest: 'Envoyer la demande',
      quotePay: 'Montant à payer',
      quoteRefund: 'Montant qui vous sera remboursé',
      quoteAgree: 'J’ai lu et j’accepte toutes les conditions',
      quoteAccept: 'J’accepte',
      quoteDecline: 'Je refuse',
      quoteAccepted: 'Accord enregistré, en attente du paiement',
      quoteSettled: 'Paiement enregistré, traitement en cours',
      quoteMustAgree: 'Vous devez d’abord accepter les conditions',
      reqRejected: 'Refusée',
      requestSent: 'Votre demande a bien été envoyée, nous vous contacterons bientôt.',
      previousRequests: 'Vos demandes précédentes',
      reqDone: 'Traitée',
      reqPending: 'En cours',
      trackNotFound: 'Aucune demande trouvée avec ces informations',
    },
  };

  // Explicit mapping for server error strings returned in Arabic.
  const SERVER_ERRORS_EN = ["No request found with these details.", "Attach the required documents.", "Attach the passport copy.", "8 files maximum.", "Invalid or expired promo code.", "No discount is possible on this flight.", "You already have 3 requests in progress, we will call you.", "No offer is awaiting your agreement.", "The offer changed, refresh and review it.", "Offer expired, search again.", "Choose two different cities for each flight.", "The departure date is in the past.", "Flight dates must be in order.", "Add at least two destinations.", "No destination.", "9 seats maximum.", "Invalid date.", "Missing or too long field.", "The supplier returned no price.", "The supplier returned no search reference.", "The supplier returned no passport reference.", "Could not confirm the price.", "Unreadable supplier response.", "The file must be JPG, PNG or PDF.", "The file is larger than 4 MB.", "The file content does not match its type.", "Traveller count does not match.", "Invalid traveller count.", "Invalid gender.", "Invalid nationality code (2-letter ISO, e.g. DZ).", "Names in Latin letters only.", "Invalid passport number.", "The passport expires before the travel date.", "Invalid email.", "The phone starts with 05, 06 or 07 and has 10 digits.", "Your request is being processed, please wait.", "Too many requests, try again in a minute.", "Too many attempts, please wait.", "The request is too large.", "Invalid request.", "No request found with these details.", "Invalid request type.", "Please write your note.", "You have too many open requests, we will contact you.", "Booking result unknown. Please contact us.", "The supplier requires a passport copy for this flight.", "This flight requires immediate issue and cannot be held.", "Server error.", "JSON required.", "Unauthorized.", "Refused.", "Not found.", "Action not possible.", "Request not found."];

  const SERVER_ERRORS_FR = [
    ['لم نجد طلباً بهذه البيانات', 'Aucune demande avec ces informations.'],
    ['أرفق الوثائق الإجبارية', 'Joignez les pièces obligatoires.'],
    ['أرفق صورة جواز السفر', 'Joignez la copie du passeport.'],
    ['8 ملفات على الأكثر', '8 fichiers au maximum.'],
    ['كود التخفيض غير صالح أو منتهي', 'Code promo invalide ou expiré.'],
    ['لا يمكن تطبيق التخفيض على هذه الرحلة', 'Aucune remise possible sur ce vol.'],
    ['لديك 3 طلبات قيد المعالجة، سنتصل بك', 'Vous avez déjà 3 demandes en cours, nous vous appellerons.'],
    ['لا يوجد عرض ينتظر موافقتك', 'Aucune offre en attente de votre accord.'],
    ['تغير العرض، حدّث الصفحة وراجعه', 'L’offre a changé, actualisez la page et vérifiez-la.'],
    ['انتهت صلاحية العرض، أعد البحث', 'Offre expirée, relancez la recherche.'],
    ['اختر مدينتين مختلفتين في كل رحلة', 'Choisissez deux villes différentes pour chaque vol.'],
    ['تاريخ الذهاب في الماضي', 'La date de départ est dans le passé.'],
    ['تواريخ الرحلات يجب أن تكون بالترتيب', 'Les dates des vols doivent se suivre.'],
    ['أضف وجهتين على الأقل', 'Ajoutez au moins deux destinations.'],
    ['لا توجد وجهة', 'Aucune destination.'],
    ['الحد الأقصى 9 مقاعد', '9 places au maximum.'],
    ['تاريخ غير صحيح', 'Date invalide.'],
    ['خانة ناقصة أو طويلة', 'Champ manquant ou trop long.'],
    ['لم يرجع المزود سعراً', 'Le fournisseur n’a pas renvoyé de prix.'],
    ['لم يرجع المزود معرف البحث', 'Le fournisseur n’a pas renvoyé d’identifiant de recherche.'],
    ['لم يرجع المزود معرف صورة الجواز', 'Le fournisseur n’a pas renvoyé d’identifiant pour la copie du passeport.'],
    ['تعذر تأكيد السعر', 'Impossible de confirmer le prix.'],
    ['رد غير مفهوم من المزود', 'Réponse illisible du fournisseur.'],
    ['الملف يجب أن يكون JPG أو PNG أو PDF', 'Le fichier doit être JPG, PNG ou PDF.'],
    ['الملف أكبر من 4 ميغا', 'Le fichier dépasse 4 Mo.'],
    ['محتوى الملف لا يطابق نوعه', 'Le contenu du fichier ne correspond pas à son type.'],
    ['عدد المسافرين غير مطابق', 'Nombre de voyageurs incorrect.'],
    ['عدد المسافرين غير صحيح', 'Nombre de voyageurs invalide.'],
    ['الجنس غير صحيح', 'Sexe invalide.'],
    ['رمز الجنسية غير صحيح', 'Code de nationalité invalide (2 lettres ISO, ex. DZ).'],
    ['الاسم واللقب بالحروف اللاتينية فقط', 'Nom et prénom en lettres latines uniquement.'],
    ['رقم جواز السفر غير صحيح', 'Numéro de passeport invalide.'],
    ['جواز السفر ينتهي قبل تاريخ الرحلة', 'Le passeport expire avant la date du voyage.'],
    ['البريد الإلكتروني غير صحيح', 'E-mail invalide.'],
    ['رقم الهاتف يبدأ بـ 05 أو 06 أو 07 ويتكون من 10 أرقام', 'Le téléphone commence par 05, 06 ou 07 et comporte 10 chiffres.'],
    ['جارٍ معالجة طلبك، انتظر لحظات', 'Votre demande est en cours de traitement, patientez.'],
    ['طلبات كثيرة، أعد المحاولة بعد دقيقة', 'Trop de demandes, réessayez dans une minute.'],
    ['محاولات كثيرة، انتظر قليلاً', 'Trop de tentatives, patientez.'],
    ['الطلب كبير جداً', 'Demande trop volumineuse.'],
    ['طلب غير صحيح', 'Demande invalide.'],
    ['لم نجد طلباً بهذه البيانات', 'Aucune demande trouvée avec ces informations.'],
    ['نوع الطلب غير صحيح', 'Type de demande invalide.'],
    ['اكتب ملاحظتك', 'Veuillez écrire votre remarque.'],
    ['لديك طلبات مفتوحة كثيرة، سنتصل بك', 'Vous avez trop de demandes ouvertes, nous vous contacterons.'],
    ['نتيجة الحجز غير معروفة. تحقق من لوحة Volz قبل أي محاولة جديدة', 'Résultat de réservation inconnu. Vérifiez le tableau Volz avant de réessayer.'],
    ['المزود يطلب صورة الجواز لهذه الرحلة، اطلبها من الزبون وأعد الطلب', 'Le fournisseur exige une copie du passeport pour ce vol.'],
    ['هذه الرحلة تشترط الإصدار الفوري ولا تقبل option', 'Ce vol exige une émission immédiate et n’accepte pas d’option.'],
    ['خطأ في الخادم', 'Erreur du serveur.'],
    ['JSON فقط', 'Format JSON requis.'],
    ['غير مصرح', 'Non autorisé.'],
    ['مرفوض', 'Refusé.'],
    ['غير موجود', 'Introuvable.'],
    ['إجراء غير ممكن', 'Action impossible.'],
    ['الطلب غير موجود', 'Demande introuvable.'],
  ];

  let lang = 'ar';
  try {
    const saved = localStorage.getItem('lang');
    lang = ['fr', 'en'].includes(saved) ? saved : 'ar';
  } catch {
    lang = 'ar';
  }

  function applyDirection() {
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }

  function getLang() {
    return lang;
  }

  function setLang(next) {
    lang = ['fr', 'en'].includes(next) ? next : 'ar';
    try {
      localStorage.setItem('lang', lang);
    } catch {
      // Ignore storage errors (private browsing)
    }
    applyDirection();
  }

  function t(key) {
    return (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.ar[key] || key;
  }

  function serverError(message) {
    const msg = String(message || '');
    if (lang === 'ar') return msg;
    if (lang === 'en') {
      const i = SERVER_ERRORS_FR.findIndex(([ar]) => ar === msg);
      if (i >= 0 && SERVER_ERRORS_EN[i]) return SERVER_ERRORS_EN[i];
      return /[\u0600-\u06FF]/.test(msg) ? 'Something went wrong. Please check your details and try again.' : msg;
    }

    for (const [ar, fr] of SERVER_ERRORS_FR) {
      if (msg === ar) return fr;
    }

    if (msg.startsWith('رمز مطار غير صحيح:')) {
      return 'Code aéroport invalide : ' + msg.split(':').slice(1).join(':').trim();
    }
    if (msg.startsWith('العملة ليست بالدينار:')) {
      return 'Devise autre que le dinar : ' + msg.split(':').slice(1).join(':').trim();
    }
    if (msg.startsWith('رفض المزود الطلب (')) {
      const m = /\((\d+)\)/.exec(msg);
      return `Demande refusée par le fournisseur (${m ? m[1] : '?'}).`;
    }
    if (msg.startsWith('تغير السعر إلى')) {
      const m = /تغير السعر إلى\s+([0-9.,]+)/.exec(msg);
      return `Le prix est passé à ${m ? m[1] : '?'} DA. Vérifiez-le puis renvoyez la demande.`;
    }
    if (msg.startsWith('تاريخ ميلاد ') && msg.endsWith(' لا يطابق فئة المسافر')) {
      const name = msg.slice('تاريخ ميلاد '.length, -' لا يطابق فئة المسافر'.length).trim();
      return `La date de naissance de ${name} ne correspond pas à sa catégorie.`;
    }
    const partialMatch = /^تم رفع (\d+) من (\d+) صور جواز\. انتظر (\d+) ثانية/.exec(msg);
    if (partialMatch) {
      return `${partialMatch[1]} sur ${partialMatch[2]} copies de passeport envoyées. Patientez ${partialMatch[3]} s puis réessayez.`;
    }
    const waitMatch = /^تم بلوغ حد رفع الجوازات\. انتظر (\d+) ثانية/.exec(msg);
    if (waitMatch) {
      return `Limite d’envoi de passeports atteinte. Patientez ${waitMatch[1]} s puis réessayez.`;
    }
    return msg;
  }

  applyDirection();

  return { getLang, setLang, t, serverError, applyDirection };
})();
