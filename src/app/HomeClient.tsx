"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, MapPin, Star, Wind, Thermometer, Menu, X, Phone, Building2, Mail, FileText, Plus, Minus } from "lucide-react";
import { Playfair_Display, Inter } from 'next/font/google';
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { lienReservation } from "@/lib/site";
import PiedDePage from "@/components/PiedDePage";
import RechercheAccueil from "./RechercheAccueil";
import { useNoel } from "@/components/noel/useNoel";
import { SapinBande, SapinHero } from "@/components/noel/Sapin";
import { DecorNoel } from "@/components/noel/Decor";
import { PanneauAvent } from "@/components/noel/PanneauAvent";
import { useModale } from "@/hooks/useModale";

// --- TYPOGRAPHIE ---
const serif = Playfair_Display({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-serif' });
const sans = Inter({ subsets: ['latin'], variable: '--font-sans' });

// --- DATA ---
const CONFIG = {
  weatherApi: "/api/meteo",
  
  texts: {
    fr: {
      subtitle: "Bienvenue chez vous. Toulon, Mourillon",
      book: "Réserver",
      info: "Brochure", 
      viewMap: "Voir sur la carte",
      seminar: "Organiser un séminaire",
      cowork: "Espace Coworking",
      menu_pro: "Espace Pro",
      menu_contact: "Contact",
      menu_close: "Fermer",
      reopening_may1: "Réouverture ce 1er Mai",
      villa_push: "Disponible en Villa (Privatisation)",
      pro_title: "Professionnels",
      pro_desc: "Un cadre inspirant pour vos équipes. Séminaires, journées d'étude ou coworking face à la mer.",
      pro_voir: "Ce qu'on met à votre disposition",
      pro_retour: "Retour",
      pro_seminaire: ["Salle vue mer, jusqu'à 40 personnes", "Matériel de projection", "Visioconférence (Kandao Meeting)", "Patio pour les pauses et les repas", "Wifi haut débit"],
      pro_cowork: ["Multi-espaces, selon votre humeur", "Casques pour s'isoler", "Imprimante à disposition", "Wifi haut débit", "Soft & grignotage inclus"]
    },
    en: {
      subtitle: "Welcome Home. Toulon, Mourillon ",
      book: "Book Now",
      info: "Brochure", 
      viewMap: "View on map",
      seminar: "Organize a seminar",
      cowork: "Coworking Space",
      menu_pro: "Business",
      menu_contact: "Contact",
      menu_close: "Close",
      reopening_may1: "Reopening May 1st",
      villa_push: "Available as Villa (Private Rental)",
      pro_title: "Business & Events",
      pro_desc: "An inspiring setting for your teams. Seminars, study days or coworking facing the sea.",
      pro_voir: "What we provide",
      pro_retour: "Back",
      pro_seminaire: ["Sea-view room, up to 40 people", "Projection equipment", "Video conferencing (Kandao Meeting)", "Patio for breaks and meals", "High-speed wifi"],
      pro_cowork: ["Several spaces to suit your mood", "Headphones to focus", "Printer available", "High-speed wifi", "Soft drinks & snacks included"]
    }
  },

 // --- CONFIG POPUP (Rooftop Les Voiles) ---

  popup: {
    endDate: "2026-07-30", // Après cette date, la pop-up ne s'affiche plus
    image: "/images/popuproof.jpg", // Photo du rooftop en fond de la pop-up
    link: "/rooftop-les-voiles", // Clic → la carte du rooftop (navigation interne)
    teaser_intro: { fr: "Vous l'attendiez…", en: "You've been waiting…" },
    teaser_punch: { fr: "Il revient.", en: "It's back." },
    teaser_hook: { fr: "Et cette fois, tous les soirs !", en: "And this time, every evening!" },
    eyebrow: { fr: "Les Voiles · Toulon", en: "Les Voiles · Toulon" },
    title: { fr: "Le Rooftop", en: "The Rooftop" },
    tagline: { fr: "Eat & Drink · Sunset", en: "Eat & Drink · Sunset" },
    hours: { fr: "Ouvert de 17h à 22h", en: "Open 5 → 10pm" },
    reservation: { fr: "Réservation obligatoire", en: "Booking required" },
    cta: { fr: "Découvrir la carte", en: "See the menu" },
    dismiss: { fr: "Non merci", en: "No thanks" },
  },

  corniche: {
    title: "Best Western Plus La Corniche", 
    /* `brand` est la ligne du haut, `shortTitle` le grand titre de la carte.
       Les cartes annoncaient « L'Horizon » et « Le Refuge » : de jolis noms,
       mais personne ne cherche un hotel sous ce nom-la et rien ne disait
       lequel des deux etablissements on regardait. La marque passe au-dessus,
       le nom reel devient le titre. */
    brand: "Best Western Plus",
    shortTitle: "La Corniche", 
    tagline: { fr: "Vivre face à la mer", en: "Living by the sea" },
    stars: 4,
    features: {
      fr: ["Soins uniques by Byca", "Espace gym (Exclusivité : Zwift Ride)", "Réception 24/24", "Accès Plage"],
      en: ["Unique Byca Amenities", "Gym (Zwift Ride Exclusive)", "24/7 Reception", "Beach Access"]
    },
    desc: {
      fr: "L'expérience 4 étoiles les pieds dans l'eau. Rade de Toulon, balcon panoramique et embruns.",
      en: "The 4-star experience right on the water. Toulon harbor, panoramic balconies and sea spray."
    },
    address: "17 Littoral Frédéric Mistral, 83000 Toulon",
    phone: "04 94 41 35 12",
    email: "contact-corniche@htbm.fr",
    bookingUrl: lienReservation("corniche", "fr"),
    video: "/media/corniche.mp4",
    image: "/images/corniche.jpg",
  },

  voiles: {
    title: "Hôtel-Rooftop Les Voiles", 
    brand: "Hôtel-Rooftop",
    shortTitle: "Les Voiles", 
    tagline: { fr: "L'intimité sur la colline", en: "Intimacy on the hill" },
    stars: 3,
    features: {
      fr: ["Accès Plage", "Rooftop & Vue", "Petit-Déj Inclus"],
      en: ["Beach Access", "Rooftop & View", "Breakfast Included"]
    },
    desc: {
      fr: "Un boutique-hôtel intimiste niché au calme sur les hauteurs du Mourillon. Jardin secret et douceur de vivre.",
      en: "A boutique hotel nestled in the quiet heights of Mourillon. Secret garden and gentle living."
    },
    address: "124 rue Gubler, 83000 Toulon",
    phone: "04 94 41 36 23",
    email: "contact-lesvoiles@htbm.fr",
    bookingUrl: lienReservation("voiles", "fr"),
    video: "/media/voiles.mp4",
    image: "/images/voiles.jpg",
  },

  villa: {
    title: "Villa Les Voiles",
    /* « Collection Privée » ne disait pas ce qu'on vend : on louait le mot
       d'une marque de luxe pour annoncer une maison entiere a louer. La
       Villa n'est pas une gamme, c'est une location — et exclusive au sens
       propre : on la prend seul, personne d'autre n'est dans les murs.
       Contrairement aux deux autres surtitres, ce n'est pas un nom de
       marque mais une promesse : elle se traduit. */
    brand: { fr: "Location Exclusive", en: "Exclusive Rental" },
    shortTitle: "La Villa",
    tagline: { fr: "Votre hôtel privatisé en bord de mer ", en: "A seaside hotel, exclusively yours" },
    features: {
      fr: ["Jusqu'à 16 Chambres", "Rooftop Vue Mer", "Patio Ombragé", "Privatisation Totale"],
      en: ["Up to 16 Rooms", "Sea View Rooftop", "Shaded Patio", "Full Privatization"]
    },
  
    desc: {
      fr: "L'expérience unique d'un hôtel rien que pour vous, toute l'année. Une adresse secrète du Mourillon à 300m des plages.",
      en: "The unique experience of a hotel just for you, all year round. A secret address in Mourillon, 300m from the beaches."
    },
    // Le contact de la Villa, c'est la réception des Voiles (17/09/2026) —
    // plus le portable ni l'adresse du commercial.
    phone: "04 94 41 36 23",
    email: "contact-lesvoiles@htbm.fr",
    
    /* ⚠️ LA CARTE MENAIT SUR LEBONCOIN, ET LA PAGE VILLA SUR AIRBNB.
       Deux places de marché différentes pour le même bien, aucune réservation
       en direct, et un prix de plateforme au lieu du nôtre. Elle mène
       désormais à notre page, qui lit la disponibilité dans Mews et annonce le
       tarif de la plaquette — moins cher que l'annonce.
       Le retour arrière tient en une ligne : remettre l'URL leboncoin ici. */
    bookingUrl: "/villa-les-voiles-toulon",
    infoUrl: "/docs/villa-les-voiles.pdf",
    image: "/images/villa.jpg", 
  },

  pro: {
    image: "/images/business.jpg",
  },
};

export default function PageUltimeV15() {
  const [lang, setLang] = useState<"fr" | "en">("fr");
  const noel = useNoel();
  const t = CONFIG.texts[lang];

  // --- STATE 3 COLONNES ---
  const [hoveredSection, setHoveredSection] = useState<"corniche" | "voiles" | "villa" | null>(null);
  
  const [isScrolled, setIsScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [weather, setWeather] = useState<{ air: number | null; sea: number | null }>({ air: null, sea: null });
  // Le bouton "Découvrir le Rooftop" suit la visibilité de la tuile Rooftop (wifi_tiles).
  const [rooftopOn, setRooftopOn] = useState(true);
  // La carte Pros se retourne pour lister l'équipement, comme sur /reserver.
  const [proDos, setProDos] = useState(false);

  // --- POPUP STATE ---
  const [showPopup, setShowPopup] = useState(false);

  // --- COWORK MODAL ---
  const [showCoworkModal, setShowCoworkModal] = useState(false);

  // --- SEMINAIRE FORM ---
  const [showSeminarForm, setShowSeminarForm] = useState(false);
  const [seminarStep, setSeminarStep] = useState(0);
  const [seminarData, setSeminarData] = useState({ nom: '', societe: '', email: '', telephone: '', types: [] as string[], pax: '', budget: '', dates: [''], notes: '' });
  const [seminarSending, setSeminarSending] = useState(false);
  const [seminarSent, setSeminarSent] = useState(false);

  const openSeminarForm = () => {
    setSeminarStep(0);
    setSeminarData({ nom: '', societe: '', email: '', telephone: '', types: [], pax: '', budget: '', dates: [''], notes: '' });
    setSeminarSent(false);
    setSeminarSending(false);
    setShowSeminarForm(true);
  };

  const toggleSeminarType = (t: string) =>
    setSeminarData(p => ({ ...p, types: p.types.includes(t) ? p.types.filter(x => x !== t) : [...p.types, t] }));

  const handleSeminarSubmit = async () => {
    setSeminarSending(true);
    const validDates = seminarData.dates.filter(Boolean);
    const titre = [
      seminarData.types.join(' + '),
      seminarData.pax ? `${seminarData.pax} pers.` : null,
      seminarData.budget ? `Budget : ${seminarData.budget}` : null,
    ].filter(Boolean).join(' · ');
    const commentaires = [
      seminarData.notes || null,
      validDates.length > 1 ? `Dates multiples : ${validDates.join(', ')}` : null,
    ].filter(Boolean).join('\n');

    const { error: dbError } = await supabase.from('suivi_commercial').insert([{
      hotel_id: 'f9d59e56-9a2f-433e-bcf4-f9753f105f32',
      nom_client: seminarData.nom,
      societe: seminarData.societe || null,
      email: seminarData.email,
      telephone: seminarData.telephone || null,
      titre_demande: titre || 'Demande site web',
      commentaires: commentaires || null,
      date_evenement: validDates[0] || null,
      date_relance: new Date().toISOString().split('T')[0],
      statut: 'Nouveau',
      source: 'Site web',
      created_at: new Date().toISOString(),
    }]);

    if (dbError) {
      console.error('Supabase error:', dbError.message);
      alert('Erreur : ' + dbError.message);
      setSeminarSending(false);
      return;
    }

    try {
      const res = await fetch('/api/seminaire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(seminarData),
      });
      const json = await res.json();
      console.log('Email route response:', res.status, json);
    } catch (e) {
      console.error('Email fetch error:', e);
    }

    setSeminarSending(false);
    setSeminarSent(true);
  };
  
  // --- MOBILE EXPAND STATE ---
  const [mobileExpandLeft, setMobileExpandLeft] = useState(false);
  const [mobileExpandRight, setMobileExpandRight] = useState(false);
  const [mobileExpandVilla, setMobileExpandVilla] = useState(false);

  const vidRefLeft = useRef<HTMLVideoElement>(null);
  const vidRefRight = useRef<HTMLVideoElement>(null);

  // Les vidéos étaient chargées ET jouées en boucle au montage sur tous les
  // appareils, masquées par opacity:0 : 37 Mo streamés depuis archive.org à
  // chaque visite. Désormais elles ne se montent et ne se lancent que sur une
  // action de l'utilisateur — le survol de la carte sur desktop, le bouton
  // « + » qui déplie le cartouche sur mobile. Ce dernier cas est le
  // comportement historique : au tap, le navigateur mobile émet un
  // mouseenter, ce qui lançait la vidéo. On le garde, mais sans rien
  // précharger tant que personne n'a rien demandé.
  const [survolDisponible, setSurvolDisponible] = useState(false);
  const [mouvementReduit, setMouvementReduit] = useState(false);

  useEffect(() => {
    const survol = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sobre = window.matchMedia("(prefers-reduced-motion: reduce)");
    const relire = () => { setSurvolDisponible(survol.matches); setMouvementReduit(sobre.matches); };
    relire();
    survol.addEventListener("change", relire);
    sobre.addEventListener("change", relire);
    return () => {
      survol.removeEventListener("change", relire);
      sobre.removeEventListener("change", relire);
    };
  }, []);

  // Ce qui doit jouer maintenant, et ce qui doit exister dans le DOM.
  // Sur desktop la balise reste montée (preload="none", donc gratuite) pour
  // que le survol soit instantané ; sur mobile elle n'apparaît qu'au dépliage.
  const videoActive = {
    corniche: !mouvementReduit && (survolDisponible ? hoveredSection === "corniche" : mobileExpandLeft),
    voiles:   !mouvementReduit && (survolDisponible ? hoveredSection === "voiles"   : mobileExpandRight),
  };
  const videoMontee = {
    corniche: !mouvementReduit && (survolDisponible || mobileExpandLeft),
    voiles:   !mouvementReduit && (survolDisponible || mobileExpandRight),
  };

  useEffect(() => {
    ([[vidRefLeft, videoActive.corniche], [vidRefRight, videoActive.voiles]] as const)
      .forEach(([ref, actif]) => {
        const v = ref.current;
        if (!v) return;
        v.defaultMuted = true;
        v.muted = true;
        if (actif) v.play().catch(() => {});
        else v.pause();
      });
  }, [videoActive.corniche, videoActive.voiles]);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    fetch(CONFIG.weatherApi).then(r => r.json()).then(d => setWeather({ air: d.air, sea: d.sea })).catch(() => {});
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Visibilité du bouton Rooftop = état de la tuile "rooftop" des Voiles (pilotée dans /wifi-admin).
  useEffect(() => {
    supabase.from("wifi_tiles").select("visible")
      .eq("slug", "rooftop").eq("hotel_id", "ded6e6fb-ff3c-4fa8-ad07-403ee316be53")
      .maybeSingle()
      .then(({ data }) => { if (data) setRooftopOn(!!data.visible); });
  }, []);

  // --- POPUP LOGIC ---
  useEffect(() => {
  const now = new Date();
  const limit = new Date(CONFIG.popup.endDate);
  // On change le nom ici 👇
  const hasSeen = localStorage.getItem("popup_rooftop_seen");

  if (now < limit && !hasSeen) {
    const timer = setTimeout(() => setShowPopup(true), 2000); 
    return () => clearTimeout(timer);
  }
}, []);

  const closePopup = () => {
  setShowPopup(false);
  // Et ici aussi 👇
  localStorage.setItem("popup_rooftop_seen", "true");
};

  // Échap, piège à focus et verrou de défilement pour les quatre modales.
  const refMenu = useModale<HTMLDivElement>(menuOpen, () => setMenuOpen(false));
  const refPopup = useModale<HTMLDivElement>(showPopup, closePopup);
  const refCowork = useModale<HTMLDivElement>(showCoworkModal, () => setShowCoworkModal(false));
  const refSeminaire = useModale<HTMLDivElement>(showSeminarForm, () => setShowSeminarForm(false));

  const getFlexClass = (id: "corniche" | "voiles" | "villa") => {
    if (hoveredSection === null) return "md:flex-1";
    return hoveredSection === id ? "md:flex-[2]" : "md:flex-[1]";
  };

  return (
    <div className={`${serif.variable} ${sans.variable} font-sans min-h-screen bg-cream text-slate-900 selection:bg-blue-100`}>
      
      {/* --- SCHEMA.ORG (JSON-LD) ---
          ⚠️ UNE BALISE `<script>` ORDINAIRE, PAS `next/script`.
          Ce bloc a passé des mois à ne servir à personne : `<Script>` pose sa
          balise APRÈS l'hydratation, donc le HTML livré au robot ne contenait
          rien — ni les coordonnées géographiques, ni les étoiles, ni les
          équipements. Vérifié le 28/08/2026 : zéro occurrence de « 43.1071245 »
          ou de « starRating » dans la page servie. Google finit parfois par
          exécuter le JavaScript, les robots des IA presque jamais, et le
          balisage est justement ce qu'ils viennent chercher.
          Une balise ordinaire dans un composant client est rendue côté serveur
          comme le reste : elle part avec la page. C'est ce que fait déjà
          `/rooftop-les-voiles`, dont le balisage, lui, arrive bien. */}
      <script id="hotel-schema" type="application/ld+json"
        dangerouslySetInnerHTML={{
            __html: JSON.stringify([
            {
                "@context": "https://schema.org",
                "@type": "Hotel",
                "@id": "https://hotels-toulon-mer.com/#corniche",
                "name": "Best Western Plus La Corniche",
                "url": "https://hotels-toulon-mer.com/hotel-bord-de-mer-toulon",
                "image": "https://hotels-toulon-mer.com/images/corniche.jpg",
                "description": "Hôtel 4 étoiles face à la rade de Toulon, les pieds dans l'eau au Mourillon. Balcons panoramiques, restaurant de bord de mer et accès direct au littoral.",
                "telephone": "+33494413512",
                "email": "contact-corniche@htbm.fr",
                "priceRange": "€€€",
                "currenciesAccepted": "EUR",
                "address": { "@type": "PostalAddress", "streetAddress": "17 Littoral Frédéric Mistral", "addressLocality": "Toulon", "addressRegion": "Provence-Alpes-Côte d'Azur", "postalCode": "83000", "addressCountry": "FR" },
                "hasMap": "https://maps.google.com/?q=17+Littoral+Frédéric+Mistral+83000+Toulon",
                "geo": { "@type": "GeoCoordinates", "latitude": 43.1071245, "longitude": 5.9357019 },
                "starRating": { "@type": "Rating", "ratingValue": "4" },
                "amenityFeature": [
                  { "@type": "LocationFeatureSpecification", "name": "Wi-Fi gratuit (fibre)", "value": true },
                  { "@type": "LocationFeatureSpecification", "name": "Vue mer", "value": true },
                  { "@type": "LocationFeatureSpecification", "name": "Restaurant", "value": true },
                  { "@type": "LocationFeatureSpecification", "name": "Salle de séminaire", "value": true }
                ],
                "sameAs": [
                  "https://www.instagram.com/hotels_toulon_mer/",
                  "https://www.facebook.com/hotelstbm",
                  "https://fr.linkedin.com/company/best-western-plus-hotel-la-corniche"
                ]
            },
            {
                "@context": "https://schema.org",
                "@type": "Hotel",
                "@id": "https://hotels-toulon-mer.com/#voiles",
                "name": "Hôtel-Rooftop Les Voiles",
                "url": "https://hotels-toulon-mer.com/hotel-les-voiles-toulon",
                "image": "https://hotels-toulon-mer.com/images/voiles.jpg",
                "description": "Boutique-hôtel 3 étoiles intimiste niché au calme sur les hauteurs du Mourillon, à Toulon. Jardin secret, rooftop avec vue et accès aux plages.",
                "telephone": "+33494413623",
                "email": "contact-lesvoiles@htbm.fr",
                "priceRange": "€€",
                "currenciesAccepted": "EUR",
                "address": { "@type": "PostalAddress", "streetAddress": "124 rue Gubler", "addressLocality": "Toulon", "addressRegion": "Provence-Alpes-Côte d'Azur", "postalCode": "83000", "addressCountry": "FR" },
                "hasMap": "https://maps.google.com/?q=124+rue+Gubler+83000+Toulon",
                "geo": { "@type": "GeoCoordinates", "latitude": 43.109081, "longitude": 5.951233 },
                "starRating": { "@type": "Rating", "ratingValue": "3" },
                "amenityFeature": [
                  { "@type": "LocationFeatureSpecification", "name": "Wi-Fi gratuit (fibre)", "value": true },
                  { "@type": "LocationFeatureSpecification", "name": "Rooftop avec vue", "value": true },
                  { "@type": "LocationFeatureSpecification", "name": "Accès plage", "value": true },
                  { "@type": "LocationFeatureSpecification", "name": "Petit-déjeuner inclus", "value": true }
                ],
                "sameAs": [
                  "https://www.instagram.com/hotels_toulon_mer/",
                  "https://www.facebook.com/hotelstbm"
                ]
            }
            ])
        }}
      />

      {/* --- NAV --- */}
      <nav className={cn(
        "fixed top-0 inset-x-0 z-50 transition-all duration-500 px-4 md:px-6 py-4 flex justify-between items-center",
        isScrolled ? "bg-white/95 backdrop-blur-md border-b border-black/5 py-3 shadow-sm" : "bg-transparent"
      )}>
        
        <Link href="/" className="flex items-center gap-3 z-50 relative group">
             <div className="relative w-10 h-10 md:w-12 md:h-12 rounded-full overflow-hidden shadow-sm border border-white/20 bg-white">
                <Image src="/images/cigale-or-512.png" alt="Logo Hôtels Toulon Bord de Mer" fill sizes="48px" className="object-contain p-1.5" />
             </div>
             <div className="flex flex-col">
                <span className="font-serif font-bold text-sm md:text-base tracking-tight text-slate-900 group-hover:text-blue-600 transition-colors">
                    Hôtels Toulon Bord de Mer
                </span>
             </div>
        </Link>

        <div className="flex items-center gap-4 md:gap-6">
            <div className="flex items-center gap-1 bg-white/50 rounded-full px-2 py-1 border border-black/5 text-xs font-medium">
                <button onClick={() => setLang('fr')} className={cn("px-2 py-1 rounded-full transition-colors", lang === 'fr' ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900")}>FR</button>
                <button onClick={() => setLang('en')} className={cn("px-2 py-1 rounded-full transition-colors", lang === 'en' ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900")}>EN</button>
            </div>

            <div className="hidden md:flex items-center gap-4 text-xs font-medium text-slate-500 uppercase tracking-widest border-l border-black/10 pl-6">
            {weather.air && <span className="flex items-center gap-2"><Wind className="w-3 h-3" /> {weather.air}°C Air</span>}
            {weather.sea && <span className="flex items-center gap-2"><Thermometer className="w-3 h-3" /> {weather.sea}°C Mer</span>}
            </div>

            <button onClick={() => setMenuOpen(true)} className="p-2 hover:bg-black/5 rounded-full transition-colors">
            <Menu className="w-6 h-6 text-slate-800" />
            </button>
        </div>
      </nav>

      {/* --- MENU --- */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div 
            ref={refMenu} role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-slate-900 text-cream flex flex-col justify-center items-center p-4"
          >
            <button onClick={() => setMenuOpen(false)} aria-label={t.menu_close} className="absolute top-6 right-6 p-4 hover:rotate-90 transition-transform duration-500">
              <X className="w-8 h-8" />
            </button>
            <div className="flex flex-col gap-4 md:gap-6 text-center font-serif text-3xl md:text-5xl">
              <a href="/group-packages" className="text-cream hover:text-gold transition-colors">Packages Groupes</a>
              {/* Le lien suit la langue affichée, il ne la devine pas.
                  `CONFIG.*.bookingUrl` est calcule une fois, hors du composant,
                  donc fige en francais : depuis le menu en anglais, « Les
                  Voiles » renvoyait sur /reserver au lieu de /en/book — et
                  c'est le lien le plus visible du site apres les deux boutons
                  des cartes. Les boutons, eux, passaient deja `lang`. */}
              <a href={lienReservation("corniche", lang)} className="text-cream hover:text-gold transition-colors">{CONFIG.corniche.title}</a>
              <a href={lienReservation("voiles", lang)} className="text-cream hover:text-gold transition-colors">{CONFIG.voiles.title}</a>
              <a href={CONFIG.villa.bookingUrl} className="text-cream hover:text-gold transition-colors">{CONFIG.villa.title}</a>
              {rooftopOn && <Link href="/rooftop-les-voiles" className="text-cream hover:text-gold transition-colors">Le Rooftop</Link>}
              <Link href="/journal" className="text-2xl md:text-4xl italic text-cream/70 hover:text-cream transition-colors mt-2">
                  Le Journal
              </Link>
              <div className="h-px w-24 bg-white/20 mx-auto my-4"/>
              <div className="flex flex-col gap-3 font-sans text-lg md:text-xl font-light opacity-80">
                  <button onClick={() => { setMenuOpen(false); openSeminarForm(); }} className="hover:text-white flex items-center justify-center gap-2">
                      <Building2 className="w-5 h-5"/> {t.menu_pro}
                  </button>
                  <a href={`mailto:${CONFIG.corniche.email}`} className="text-cream hover:text-gold flex items-center justify-center gap-2">
                      <Mail className="w-5 h-5"/> {t.menu_contact}
                  </a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

   {/* --- POPUP ROOFTOP LES VOILES (photo composée + texte, bilingue) --- */}
      <AnimatePresence>
        {showPopup && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          >
            <motion.div
              ref={refPopup} role="dialog" aria-modal="true" aria-label={CONFIG.popup.title[lang]} tabIndex={-1}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md overflow-hidden rounded-2xl shadow-2xl mx-4"
            >
              {/* Croix de fermeture */}
              <button onClick={closePopup} aria-label={CONFIG.popup.dismiss[lang]} className="absolute top-3 right-3 z-30 p-2 bg-black/40 hover:bg-black/60 text-white rounded-full transition-colors backdrop-blur-sm">
                <X className="w-5 h-5" />
              </button>

              {/* Photo du rooftop en fond, cliquable → la carte */}
              <Link href={CONFIG.popup.link} onClick={closePopup} className="group block">
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-navy-deep">
                  <Image
                    src={CONFIG.popup.image}
                    alt={`${CONFIG.popup.title[lang]} — ${CONFIG.popup.tagline[lang]}`}
                    fill
                    sizes="(max-width: 448px) 100vw, 448px"
                    className="object-cover object-center transition-transform duration-[1400ms] group-hover:scale-105"
                  />
                  {/* Dégradés haut + bas pour la lisibilité du texte, cocktails visibles au milieu */}
                  <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-navy-deep/85 via-navy-deep/40 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-navy-deep/95 via-navy-deep/45 to-transparent" />

                  {/* Accroche — en haut, sur le ciel, en 3 temps pour le rythme */}
                  <div className="absolute inset-x-0 top-0 px-8 pt-7 pb-6 text-center text-white">
                    <p className="text-[11px] uppercase tracking-[0.28em] text-gold">{CONFIG.popup.eyebrow[lang]}</p>
                    <p className="mt-4 font-serif text-lg italic text-white/85 drop-shadow">{CONFIG.popup.teaser_intro[lang]}</p>
                    <p className="mt-1 font-serif text-3xl font-semibold drop-shadow">{CONFIG.popup.teaser_punch[lang]}</p>
                    <span className="mt-3 inline-block rounded-full bg-navy-deep/80 px-4 py-1.5 font-serif text-base italic text-gold shadow-md backdrop-blur-sm">{CONFIG.popup.teaser_hook[lang]}</span>
                  </div>

                  {/* Concept Eat & Drink + CTA — en bas */}
                  <div className="absolute inset-x-0 bottom-0 p-6 text-center text-white">
                    <h3 className="font-serif text-4xl font-semibold drop-shadow">{CONFIG.popup.title[lang]}</h3>
                    <p className="mt-1 font-serif italic text-xl text-gold">{CONFIG.popup.tagline[lang]}</p>
                    <p className="mt-2 text-[12px] font-medium uppercase tracking-widest text-white/80">{CONFIG.popup.hours[lang]}</p>
                    <p className="mt-1 text-[12px] font-semibold uppercase tracking-widest text-gold">{CONFIG.popup.reservation[lang]}</p>

                    <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-gold px-8 py-3 text-sm font-bold tracking-wide text-navy-deep shadow-lg transition-transform group-hover:scale-105">
                      {CONFIG.popup.cta[lang]} <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </Link>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* --- HERO --- */}
      <header className="relative flex flex-col items-center justify-center text-center px-4 pt-24 pb-10 md:pt-28 md:pb-14">
        <motion.div 
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}
          className="flex flex-col items-center"
        >
          <h1 className="font-serif text-5xl md:text-8xl text-slate-900 leading-none mb-2">Bord de Mer</h1>
          <span className="font-serif text-4xl md:text-7xl italic text-slate-500 leading-none">Collection</span>
        </motion.div>
        <motion.p 
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 0.4 }}
          className="mt-8 text-xs md:text-sm uppercase tracking-[0.3em] text-slate-400 font-sans"
        >
          {t.subtitle}
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.6 }} className="w-full">
          <RechercheAccueil langue={lang} />
        </motion.div>
        {/* Noël (Martin, 10/12/2026) : rien hors de la période du calendrier de l'Avent. */}
        <SapinBande noel={noel} langue={lang} />
        <SapinHero noel={noel} langue={lang} />
      </header>
      <DecorNoel noel={noel} />
      <PanneauAvent noel={noel} langue={lang} />

      {/* --- TRIPLE SPLIT SECTION (CORNICHE / VOILES / VILLA) --- */}
      <section className="relative w-full max-w-[1900px] mx-auto min-h-[85vh] md:h-[800px] flex flex-col md:flex-row px-2 md:px-6 pb-6 gap-2 md:gap-4">
        
        {/* --- 1. CORNICHE --- */}
        <div 
          className={cn(
            "group relative overflow-hidden rounded-2xl transition-[flex-grow] duration-700 ease-in-out cursor-pointer bg-slate-200 [contain:layout_paint]",
            "flex-1 min-h-[420px] md:h-full", 
            getFlexClass("corniche")
          )}
          onMouseEnter={() => setHoveredSection("corniche")}
          onMouseLeave={() => setHoveredSection(null)}
        >
            {/* Comme Les Voiles depuis le 29/10/2026 : la carte mène au tunnel de réservation, plus au portail wifi. */}
            <Link href={lienReservation("corniche", lang)} className="absolute inset-0 z-10" aria-label={CONFIG.corniche.title} />
            
            <div className="absolute inset-0 pointer-events-none">
                <Image src={CONFIG.corniche.image} alt="Corniche" fill sizes="(max-width: 768px) 100vw, (max-width: 1900px) 50vw, 950px" className="object-cover transition-transform duration-1000 group-hover:scale-105 z-0"/>
                {videoMontee.corniche && (
                  <video ref={vidRefLeft} src={CONFIG.corniche.video} poster={CONFIG.corniche.image} muted loop playsInline preload="none" className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out z-10" style={{ opacity: videoActive.corniche ? 1 : 0 }} />
                )}
                <div className="absolute inset-0 voile-carte z-20" />
            </div>

            <div className="relative z-30 h-full flex flex-col justify-between p-6 md:p-10 text-white pointer-events-none">
                <div className="transform transition-all duration-500 translate-y-0 group-hover:-translate-y-2 pt-4 md:pt-0">
                    <div className="flex items-center justify-between mb-3 opacity-90 gap-4"> 
                        <div className="flex items-center gap-3">
                            <span className="uppercase tracking-[0.25em] text-[11px] md:text-xs font-bold text-white/90 sur-photo">{CONFIG.corniche.brand}</span>
                            <div className="flex text-[#FFD84D] drop-shadow-md">
                                <Star className="w-3 h-3 fill-current"/><Star className="w-3 h-3 fill-current"/><Star className="w-3 h-3 fill-current"/><Star className="w-3 h-3 fill-current"/>
                            </div>
                        </div>
                        
                        {/* BOUTON + (MOBILE ONLY) */}
                        <button 
                            onClick={(e) => {
                                e.preventDefault(); 
                                e.stopPropagation();
                                setMobileExpandLeft(!mobileExpandLeft);
                            }}
                            className="md:hidden pointer-events-auto mr-1 p-2 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white active:bg-white/40 transition-colors flex-shrink-0"
                            aria-label="Voir les détails"
                        >
                            {mobileExpandLeft ? <Minus className="w-4 h-4"/> : <Plus className="w-4 h-4"/>}
                        </button>
                    </div>

                    <h2 className="font-serif text-5xl md:text-7xl leading-none sur-photo text-white mb-2">{CONFIG.corniche.shortTitle}</h2>
                    <p className="font-serif italic text-xl md:text-2xl text-amber-50 font-medium sur-photo">{CONFIG.corniche.tagline[lang]}</p>
                </div>

                <div className={cn(
                    "space-y-6 transition-all duration-500",
                    mobileExpandLeft ? "max-h-[500px] opacity-100 mt-4" : "max-h-0 opacity-0 overflow-hidden mt-0",
                    "md:max-h-full md:mt-0 md:transform md:translate-y-4 md:opacity-0 md:group-hover:opacity-100 md:group-hover:translate-y-0"
                )}>
                    {/* TAGS FEATURES + BOUTON SOLEIL CORRIGÉ */}
                    <div className="flex flex-wrap gap-2">
                        {CONFIG.corniche.features[lang].map((feature, i) => (
                            <span key={i} className="px-3 py-1 rounded-md border border-white/30 bg-white/10 backdrop-blur-md text-white text-[10px] md:text-xs font-bold uppercase tracking-widest shadow-sm">
                            {feature}
                            </span>
                        ))}
                        
                    </div>

                    <p className="text-sm md:text-base leading-relaxed text-white font-medium drop-shadow-md max-w-md">
                        {CONFIG.corniche.desc[lang]}
                    </p>
                    <div className="flex flex-col gap-3 text-sm font-bold text-white border-l-2 border-white/60 pl-4 pointer-events-auto relative z-20">
                        <a href={`tel:${CONFIG.corniche.phone.replace(/\s/g,"")}`} className="flex items-center gap-2 hover:text-blue-200 transition-colors w-fit drop-shadow-md" style={{color:'white'}}>
                            <Phone className="w-4 h-4"/> <span>{CONFIG.corniche.phone}</span>
                        </a>
                        <a href={`https://maps.google.com/?q=${encodeURIComponent(CONFIG.corniche.address)}`} target="_blank" className="flex items-center gap-2 hover:text-blue-200 transition-colors w-fit drop-shadow-md" style={{color:'white'}}>
                            <MapPin className="w-4 h-4"/> <span>{t.viewMap}</span>
                        </a>
                    </div>
                    {/* Toute la carte est recouverte par le lien vers /wifi : sans
                        `pointer-events-auto relative z-20`, ce bouton se ferait
                        avaler par l'overlay et « Réserver » mènerait au wifi. */}
                    <a href={lienReservation("corniche", lang)} className="btn btn-clair pointer-events-auto relative z-20 w-fit px-8 py-4 font-bold tracking-wide shadow-lg hover:scale-105">
                        {t.book} <ArrowRight className="w-4 h-4" />
                    </a>
                </div>
            </div>
        </div>

        {/* --- 2. VOILES (CORRIGÉ ALIGNEMENT) --- */}
        <div 
          className={cn(
            "group relative overflow-hidden rounded-2xl transition-[flex-grow] duration-700 ease-in-out cursor-pointer bg-slate-200 [contain:layout_paint]",
            "flex-1 min-h-[420px] md:h-full",
            getFlexClass("voiles")
          )}
          onMouseEnter={() => setHoveredSection("voiles")}
          onMouseLeave={() => setHoveredSection(null)}
        >
           {/* ⚠️ CETTE CARTE MENAIT A L'ESPACE CLIENT WIFI, ET C'ETAIT UN PIEGE.
               Toute la tuile est un lien : cliquer la video, la photo, le nom de
               l'hotel — tout envoyait sur `/wifiv`, une page faite pour un client
               DEJA dans l'hotel, qui y arrive par le QR code de l'affiche borne.
               Un visiteur qui clique la plus grande image du site attend de
               decouvrir l'hotel, pas un portail wifi.
               Elle mene desormais au tunnel, qui raconte l'hotel avant de le
               vendre. `lienReservation` suit la langue : `/en/book` en anglais,
               pas `/en/reserver`, qui n'existe pas. */}
           <Link href={lienReservation("voiles", lang)} className="absolute inset-0 z-10" aria-label={CONFIG.voiles.title} />
           
           <div className="absolute inset-0 pointer-events-none">
             <Image src={CONFIG.voiles.image} alt="Voiles" fill sizes="(max-width: 768px) 100vw, (max-width: 1900px) 50vw, 950px" className="object-cover transition-transform duration-1000 group-hover:scale-105 z-0"/>
             {videoMontee.voiles && (
               <video ref={vidRefRight} src={CONFIG.voiles.video} poster={CONFIG.voiles.image} muted loop playsInline preload="none" className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out z-10" style={{ opacity: videoActive.voiles ? 1 : 0 }} />
             )}
             <div className="absolute inset-0 voile-carte z-20" />
          </div>

          <div className="relative z-30 h-full flex flex-col justify-between p-6 md:p-10 text-white pointer-events-none">
            <div className="transform transition-all duration-500 translate-y-0 group-hover:-translate-y-2 pt-4 md:pt-0">
              <div className="flex items-center justify-between mb-3 opacity-90">
                <div className="flex items-center gap-3">
                    <span className="uppercase tracking-[0.25em] text-[11px] md:text-xs font-bold text-white/90 sur-photo">{CONFIG.voiles.brand}</span>
                    <div className="flex text-[#FFD84D] drop-shadow-md"><Star className="w-3 h-3 fill-current"/><Star className="w-3 h-3 fill-current"/><Star className="w-3 h-3 fill-current"/></div>
                </div>
                {/* BOUTON + (MOBILE ONLY) */}
                <button 
                    onClick={(e) => {
                        e.preventDefault(); 
                        e.stopPropagation();
                        setMobileExpandRight(!mobileExpandRight);
                    }}
                    className="btn btn-verre md:hidden pointer-events-auto p-2 active:bg-white/40"
                    aria-label="Voir les détails"
                >
                    {mobileExpandRight ? <Minus className="w-4 h-4"/> : <Plus className="w-4 h-4"/>}
                </button>
              </div>
              
              {/* J'ai déplacé le badge APRES le titre et la tagline pour ne pas casser l'alignement */}
              <h2 className="font-serif text-5xl md:text-7xl leading-none sur-photo text-white mb-2">{CONFIG.voiles.shortTitle}</h2>
              <p className="font-serif italic text-xl md:text-2xl text-amber-50 font-medium sur-photo mb-4">{CONFIG.voiles.tagline[lang]}</p>

              {/* FERMETURE D'HIVER (Martin, 29/10/2026) : dite sur la vidéo, s'éteint seule le 1er avril. */}
              {new Date() < new Date("2027-04-01") && (
                  <p className="flex items-center gap-2 text-white text-xs md:text-sm font-semibold uppercase tracking-widest drop-shadow-md">
                       <span className="w-1.5 h-1.5 rounded-full bg-amber-300"/>
                       {lang === "en" ? "Closed for winter · reopening 1 April 2027" : "Fermé pour l’hiver · réouverture le 1er avril 2027"}
                  </p>
              )}
              {new Date() < new Date("2026-05-01") && (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-white text-[10px] font-medium uppercase tracking-widest shadow-sm">
                       <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse"/>
                       {t.reopening_may1}
                  </div>
              )}
            </div>

            <div className={cn(
                "space-y-6 transition-all duration-500",
                mobileExpandRight ? "max-h-[500px] opacity-100 mt-4" : "max-h-0 opacity-0 overflow-hidden mt-0",
                "md:max-h-full md:mt-0 md:transform md:translate-y-4 md:opacity-0 md:group-hover:opacity-100 md:group-hover:translate-y-0"
            )}>
                 {/* TAGS FEATURES */}
                 <div className="flex flex-wrap gap-2">
                    {CONFIG.voiles.features[lang].map((feature, i) => (
                        <span key={i} className="px-3 py-1 rounded-md border border-white/30 bg-white/10 backdrop-blur-md text-white text-[10px] md:text-xs font-bold uppercase tracking-widest shadow-sm">
                        {feature}
                        </span>
                    ))}
                </div>

              <p className="text-sm md:text-base leading-relaxed text-white font-medium drop-shadow-md max-w-md">
                  {CONFIG.voiles.desc[lang]}
              </p>
              
               <div className="flex flex-col gap-3 text-sm font-bold text-white border-l-2 border-white/60 pl-4 pointer-events-auto relative z-20">
                 <a href={`tel:${CONFIG.voiles.phone.replace(/\s/g,"")}`} className="flex items-center gap-2 hover:text-green-200 transition-colors w-fit drop-shadow-md" style={{color:'white'}}>
                    <Phone className="w-4 h-4"/> <span>{CONFIG.voiles.phone}</span>
                 </a>
                 <a href={`https://maps.google.com/?q=${encodeURIComponent(CONFIG.voiles.address)}`} target="_blank" className="flex items-center gap-2 hover:text-green-200 transition-colors w-fit drop-shadow-md" style={{color:'white'}}>
                    <MapPin className="w-4 h-4"/> <span>{t.viewMap}</span>
                 </a>
              </div>
              {/* Les deux boutons sont des `inline-flex` : postes en freres, ils se
                  touchaient au pixel pres — JSX supprime le retour a la ligne qui
                  les separe dans la source, et il ne reste aucune espace entre eux.
                  L'enveloppe pose l'ecart explicitement ; `flex-wrap` les empile
                  quand la carte est trop etroite pour les tenir cote a cote. */}
              <div className="flex flex-wrap items-center gap-3">
                {rooftopOn && (
                  <Link href="/rooftop-les-voiles" className="btn btn-or pointer-events-auto relative z-20 w-fit px-8 py-4 font-bold tracking-wide shadow-lg hover:scale-105">
                    🍸 {lang === "en" ? "Discover the Rooftop" : "Découvrir le Rooftop"} <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
                {/* Même précaution que sur la Corniche : l'overlay /wifiv couvre la
                    carte entière, le bouton doit repasser au-dessus. */}
                <a href={lienReservation("voiles", lang)} className="btn btn-clair pointer-events-auto relative z-20 w-fit px-8 py-4 font-bold tracking-wide shadow-lg hover:scale-105">
                  {t.book} <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* --- 3. VILLA --- */}
        <div 
          className={cn(
            "group relative overflow-hidden rounded-2xl transition-[flex-grow] duration-700 ease-in-out cursor-pointer bg-slate-200 [contain:layout_paint]",
            "flex-1 min-h-[420px] md:h-full",
            getFlexClass("villa")
          )}
          onMouseEnter={() => setHoveredSection("villa")}
          onMouseLeave={() => setHoveredSection(null)}
        >
           {/* Plus de `target="_blank"` : on ne sort plus du site, on va sur
               notre propre page de privatisation. Ouvrir un onglet pour rester
               chez soi n'a aucun sens et coûte le fil de la navigation. */}
           <Link href={CONFIG.villa.bookingUrl} className="absolute inset-0 z-10" aria-label="Villa Les Voiles — privatiser l'hôtel" />
           
           <div className="absolute inset-0 pointer-events-none">
             <Image src={CONFIG.villa.image} alt="Villa" fill sizes="(max-width: 768px) 100vw, (max-width: 1900px) 50vw, 950px" className="object-cover transition-transform duration-1000 group-hover:scale-105 z-0"/>
             <div className="absolute inset-0 voile-carte z-20" />
          </div>

          <div className="relative z-30 h-full flex flex-col justify-between p-6 md:p-10 text-white pointer-events-none">
            <div className="transform transition-all duration-500 translate-y-0 group-hover:-translate-y-2 pt-4 md:pt-0">
              <div className="flex items-center justify-between mb-3 opacity-90">
                <div className="flex items-center gap-3">
                    <span className="uppercase tracking-[0.25em] text-[11px] md:text-xs font-bold text-amber-200 sur-photo">{CONFIG.villa.brand[lang]}</span>
                </div>
                {/* BOUTON + (MOBILE ONLY) */}
                <button 
                    onClick={(e) => {
                        e.preventDefault(); 
                        e.stopPropagation();
                        setMobileExpandVilla(!mobileExpandVilla);
                    }}
                    className="btn btn-verre md:hidden pointer-events-auto p-2 active:bg-white/40"
                    aria-label="Voir les détails"
                >
                    {mobileExpandVilla ? <Minus className="w-4 h-4"/> : <Plus className="w-4 h-4"/>}
                </button>
              </div>

              <h2 className="font-serif text-5xl md:text-7xl leading-none sur-photo text-white mb-2">{CONFIG.villa.shortTitle}</h2>
              <p className="font-serif italic text-xl md:text-2xl text-amber-50 font-medium sur-photo">{CONFIG.villa.tagline[lang]}</p>
            </div>

            <div className={cn(
                "space-y-6 transition-all duration-500",
                mobileExpandVilla ? "max-h-[500px] opacity-100 mt-4" : "max-h-0 opacity-0 overflow-hidden mt-0",
                "md:max-h-full md:mt-0 md:transform md:translate-y-4 md:opacity-0 md:group-hover:opacity-100 md:group-hover:translate-y-0"
            )}>
              {/* --- C'EST ICI QUE JE L'AI RAJOUTÉ --- */}
              <div className="flex flex-wrap gap-2">
                    {CONFIG.villa.features[lang].map((feature, i) => (
                        <span key={i} className="px-3 py-1 rounded-md border border-white/30 bg-white/10 backdrop-blur-md text-white text-[10px] md:text-xs font-bold uppercase tracking-widest shadow-sm">
                        {feature}
                        </span>
                    ))}
              </div>
              
              <p className="text-sm md:text-base leading-relaxed text-white font-medium drop-shadow-md max-w-md">
                  {CONFIG.villa.desc[lang]}
              </p>
              
               <div className="flex flex-col gap-3 text-sm font-bold text-white border-l-2 border-white/60 pl-4 pointer-events-auto relative z-20">
                 <a href={`tel:${CONFIG.villa.phone.replace(/\s/g,"")}`} className="flex items-center gap-2 hover:text-amber-200 transition-colors w-fit drop-shadow-md" style={{color:'white'}}>
                    <Phone className="w-4 h-4"/> <span>{CONFIG.villa.phone}</span>
                 </a>
                 <a href={`mailto:${CONFIG.villa.email}`} className="flex items-center gap-2 hover:text-amber-200 transition-colors w-fit drop-shadow-md" style={{color:'white'}}>
                    <Mail className="w-4 h-4"/> <span>{CONFIG.villa.email}</span>
                 </a>
              </div>
              <div className="flex gap-2">
                <Link
                  href={CONFIG.villa.bookingUrl}
                  className="btn btn-clair pointer-events-auto relative z-20 w-fit px-6 py-4 font-bold tracking-wide shadow-lg hover:scale-105"
                >
                    Privatiser <ArrowRight className="w-4 h-4" />
                </Link>
                 <a href={CONFIG.villa.infoUrl} target="_blank" className="pointer-events-auto inline-flex items-center gap-2 border border-white/30 text-white px-6 py-4 rounded-full text-sm font-bold hover:bg-white/10 transition-colors backdrop-blur-sm" style={{color:'white'}}>
                    <FileText className="w-4 h-4"/> {t.info}
                </a>
              </div>
            </div>
          </div>
        </div>

      </section>

     {/* --- SECTION PRO (VERSION ILLUSTRÉE) --- */}
      <section className="py-12 px-4 bg-cream">
         <div className="max-w-[1900px] mx-auto">
             {/* Ajout de overflow-hidden pour que l'image ne dépasse pas des coins arrondis */}
             <div className="group bg-white border border-slate-200 rounded-3xl overflow-hidden flex flex-col md:flex-row shadow-sm hover:shadow-md transition-shadow">
                  
                  {/* COLONNE IMAGE (Nouvel élément) */}
                  <div className="relative w-full md:w-1/3 min-h-[300px] md:min-h-full bg-slate-100">
                      {/* J'utilise l'image de la corniche en N&B par défaut, idéalement mets une photo de salle de réunion ici */}
                      <Image 
                        src={CONFIG.pro.image}
                        alt="Espace Pro" 
                        fill 
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-700" 
                      />
                      <div className="absolute inset-0 bg-slate-900/10 mix-blend-multiply" />
                  </div>

                  {/* COLONNE CONTENU — elle se retourne.
                      Devant, la promesse ; derrière, ce qu'on a vraiment
                      (Martin, 17/09/2026 : « on ne liste nulle part ce qu'on
                      a »). Les deux faces sont empilées dans la MÊME case de
                      grille : la colonne prend la hauteur de la plus haute, et
                      rien ne saute quand on la retourne. `invisible` + `inert`
                      en plus de `backface-visibility`, qui seul laisse
                      transparaître la face cachée sur certains navigateurs. */}
                  <div className="flex-1 p-8 md:p-12 [perspective:1600px]">
                    <div className={cn(
                      "grid h-full transition-transform duration-700 ease-in-out [transform-style:preserve-3d]",
                      proDos && "[transform:rotateY(180deg)]",
                    )}>
                      <div
                        inert={proDos ? true : undefined}
                        className={cn(
                          "col-start-1 row-start-1 flex flex-col justify-center gap-8 [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transition:visibility_0s_linear_350ms]",
                          proDos && "invisible",
                        )}
                      >
                        <div>
                            <div className="flex items-center gap-3 mb-4">
                               <Building2 className="w-5 h-5 text-slate-400" />
                               <span className="text-xs font-bold tracking-widest text-slate-400 uppercase">{t.pro_title}</span>
                            </div>
                            <h3 className="font-serif text-3xl md:text-4xl text-slate-900 mb-4 leading-tight">
                               Des espaces qui inspirent.
                            </h3>
                            <p className="text-slate-600 text-base md:text-lg max-w-xl leading-relaxed">
                               {t.pro_desc}
                            </p>
                            <button
                              type="button"
                              onClick={() => setProDos(true)}
                              aria-expanded={proDos}
                              className="mt-5 inline-flex items-center gap-2 rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-900 hover:bg-slate-50 transition-colors"
                            >
                              <Plus className="w-4 h-4" /> {t.pro_voir}
                            </button>
                        </div>

                      <div className="flex flex-col sm:flex-row gap-4 w-full pt-4 border-t border-slate-100">
                         <button onClick={openSeminarForm} className="flex-1 flex items-center justify-between p-4 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-bold text-slate-700 border border-slate-100 group/btn">
                            {t.seminar} <ArrowRight className="w-4 h-4 opacity-50 group-hover/btn:translate-x-1 transition-transform"/>
                        </button>
                        <button onClick={() => setShowCoworkModal(true)} className="flex-1 flex items-center justify-between p-4 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-bold text-slate-700 border border-slate-100 group/btn">
                            {t.cowork} <ArrowRight className="w-4 h-4 opacity-50 group-hover/btn:translate-x-1 transition-transform"/>
                        </button>
                      </div>
                      </div>

                      <div
                        inert={proDos ? undefined : true}
                        className={cn(
                          "col-start-1 row-start-1 flex flex-col justify-center gap-6 [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)] [transition:visibility_0s_linear_350ms]",
                          !proDos && "invisible",
                        )}
                      >
                        <div className="grid sm:grid-cols-2 gap-6">
                          {[
                            { titre: t.seminar, liste: t.pro_seminaire },
                            { titre: t.cowork, liste: t.pro_cowork },
                          ].map((bloc) => (
                            <div key={bloc.titre}>
                              <p className="text-xs font-bold tracking-widest text-slate-400 uppercase mb-3">{bloc.titre}</p>
                              <ul className="space-y-2">
                                {bloc.liste.map((item) => (
                                  <li key={item} className="flex items-start gap-2 text-sm md:text-base text-slate-700">
                                    <span aria-hidden className="text-amber-600 font-bold">✓</span>{item}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>

                      <div className="flex flex-col sm:flex-row gap-4 w-full pt-4 border-t border-slate-100">
                         <button onClick={openSeminarForm} className="flex-1 flex items-center justify-between p-4 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-bold text-slate-700 border border-slate-100 group/btn">
                            {t.seminar} <ArrowRight className="w-4 h-4 opacity-50 group-hover/btn:translate-x-1 transition-transform"/>
                        </button>
                        <button onClick={() => setShowCoworkModal(true)} className="flex-1 flex items-center justify-between p-4 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-bold text-slate-700 border border-slate-100 group/btn">
                            {t.cowork} <ArrowRight className="w-4 h-4 opacity-50 group-hover/btn:translate-x-1 transition-transform"/>
                        </button>
                      </div>

                        <button
                          type="button"
                          onClick={() => setProDos(false)}
                          className="self-start inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900 transition-colors"
                        >
                          <ArrowRight className="w-4 h-4 rotate-180" /> {t.pro_retour}
                        </button>
                      </div>
                    </div>
                  </div>

             </div>
         </div>
      </section>

      {/* --- FOOTER (commun a tout le site) --- */}
      <PiedDePage />

      {/* ── MODAL COWORKING ── */}
      <AnimatePresence>
        {showCoworkModal && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[300] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setShowCoworkModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 32, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.97 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              ref={refCowork} role="dialog" aria-modal="true" aria-label="Coworking au Best Western Plus La Corniche" tabIndex={-1}
              className="bg-white rounded-3xl max-w-sm w-full relative overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              {/* Header */}
              <div className="relative px-8 pt-8 pb-6 text-center overflow-hidden" style={{ backgroundImage: "url('/images/pagewifi.jpg')", backgroundSize: 'cover', backgroundPosition: 'center' }}>
                <div className="absolute inset-0 bg-black/50" />
                <button onClick={() => setShowCoworkModal(false)} aria-label={t.menu_close} className="absolute top-5 right-5 text-white/60 hover:text-white transition-colors z-10">
                  <X className="w-5 h-5" />
                </button>
                <div className="relative z-10">
                  <p className="text-[10px] font-black tracking-[0.2em] text-white/60 uppercase mb-2">Coworking · BW+ La Corniche</p>
                  <h3 className="font-serif text-2xl text-white leading-tight">Face à la mer.<br/>Sans réservation.</h3>
                </div>
              </div>

              {/* Atouts */}
              <div className="px-8 py-6 space-y-2.5 border-b border-slate-100">
                {[
                  '🌊 Vue mer depuis votre poste de travail',
                  '🛋️ Multi-espaces selon votre humeur',
                  '☕ Soft & grignotage inclus dans le tarif',
                  '📶 Wifi haut débit · Imprimante à dispo',
                  '🕘 Ouvert 9h – 18h, 7j/7',
                  '🎁 1 journée offerte tous les 10 passages',
                ].map(item => (
                  <div key={item} className="text-sm text-slate-600 text-center">{item}</div>
                ))}
              </div>

              {/* Tarifs */}
              <div className="px-8 py-5 border-b border-slate-100">
                <p className="text-[10px] font-black tracking-[0.2em] text-slate-400 uppercase mb-3 text-center">Tarifs TTC</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Heure', price: '6 €' },
                    { label: 'Demi-journée', price: '12 €' },
                    { label: 'Journée', price: '18 €' },
                    { label: 'Mensuel', price: '200 €' },
                  ].map(t => (
                    <div key={t.label} className="bg-slate-50 rounded-xl px-4 py-3 text-center">
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">{t.label}</p>
                      <p className="font-black text-slate-900 text-lg">{t.price}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* CTA */}
              <div className="px-8 py-5">
                <a
                  href="tel:0494413512"
                  className="w-full bg-slate-900 hover:bg-slate-700 py-3.5 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2" style={{color:'#fff'}}
                >
                  <Phone className="w-4 h-4" style={{color:'#fff'}} /> 04 94 41 35 12
                </a>
                <p className="text-center text-[11px] text-slate-400 mt-3">Pas de réservation — venez directement.</p>
                <p className="text-center text-[11px] text-slate-400 mt-1">Promis, on sera des collègues sympas 😊</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── FORMULAIRE SÉMINAIRE ── */}
    <AnimatePresence>
      {showSeminarForm && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[300] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowSeminarForm(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            ref={refSeminaire} role="dialog" aria-modal="true" aria-label="Demande pour un séminaire" tabIndex={-1}
            className="bg-white rounded-3xl p-10 max-w-md w-full relative overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Fermer */}
            <button
              onClick={() => setShowSeminarForm(false)}
              aria-label={t.menu_close}
              className="absolute top-6 right-6 text-slate-300 hover:text-slate-700 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Barre de progression */}
            {!seminarSent && (
              <div className="flex gap-1.5 mb-10">
                {[0, 1, 2].map(i => (
                  <motion.div
                    key={i}
                    className="h-0.5 flex-1 rounded-full"
                    animate={{ backgroundColor: i <= seminarStep ? '#0f172a' : '#e2e8f0' }}
                    transition={{ duration: 0.3 }}
                  />
                ))}
              </div>
            )}

            {seminarSent ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center py-6"
              >
                <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-5">
                  <svg className="w-6 h-6 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="font-serif text-2xl text-slate-900 mb-2">Demande envoyée</h3>
                <p className="text-slate-400 text-sm leading-relaxed">Nous revenons vers vous rapidement<br/>pour construire votre séminaire.</p>
              </motion.div>
            ) : (
              <AnimatePresence mode="wait">
                {seminarStep === 0 && (
                  <motion.div key="s0" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
                    <h3 className="font-serif text-3xl text-slate-900 mb-8 leading-tight text-center">Vous êtes&nbsp;?</h3>
                    <div className="space-y-5">
                      <input
                        autoFocus
                        type="text"
                        placeholder="Votre nom *"
                        value={seminarData.nom}
                        onChange={e => setSeminarData(p => ({ ...p, nom: e.target.value }))}
                        onKeyDown={e => e.key === 'Enter' && seminarData.nom.trim() && setSeminarStep(1)}
                        className="w-full border-b border-slate-200 pb-3 text-base focus:outline-none focus:border-slate-900 transition-colors placeholder:text-slate-300 bg-transparent"
                      />
                      <input
                        type="text"
                        placeholder="Société (optionnel)"
                        value={seminarData.societe}
                        onChange={e => setSeminarData(p => ({ ...p, societe: e.target.value }))}
                        onKeyDown={e => e.key === 'Enter' && seminarData.nom.trim() && setSeminarStep(1)}
                        className="w-full border-b border-slate-200 pb-3 text-base focus:outline-none focus:border-slate-900 transition-colors placeholder:text-slate-300 bg-transparent"
                      />
                    </div>
                    <button
                      disabled={!seminarData.nom.trim()}
                      onClick={() => setSeminarStep(1)}
                      className="mt-10 w-full bg-slate-900 text-white py-3.5 rounded-xl font-bold text-sm disabled:opacity-20 hover:bg-slate-700 transition-all flex items-center justify-center gap-2"
                    >
                      Continuer <ArrowRight className="w-4 h-4" />
                    </button>
                  </motion.div>
                )}

                {seminarStep === 1 && (
                  <motion.div key="s1" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
                    <h3 className="font-serif text-3xl text-slate-900 mb-1 leading-tight text-center">Comment vous<br/>joindre&nbsp;?</h3>
                    <p className="text-sm text-slate-400 mb-8 italic text-center">Promis, pas de newsletter, pas de harcèlement&nbsp;😊</p>
                    <div className="space-y-5">
                      <input
                        autoFocus
                        type="email"
                        placeholder="Email *"
                        value={seminarData.email}
                        onChange={e => setSeminarData(p => ({ ...p, email: e.target.value }))}
                        onKeyDown={e => e.key === 'Enter' && seminarData.email.trim() && setSeminarStep(2)}
                        className="w-full border-b border-slate-200 pb-3 text-base focus:outline-none focus:border-slate-900 transition-colors placeholder:text-slate-300 bg-transparent"
                      />
                      <input
                        type="tel"
                        placeholder="Téléphone (optionnel)"
                        value={seminarData.telephone}
                        onChange={e => setSeminarData(p => ({ ...p, telephone: e.target.value }))}
                        onKeyDown={e => e.key === 'Enter' && seminarData.email.trim() && setSeminarStep(2)}
                        className="w-full border-b border-slate-200 pb-3 text-base focus:outline-none focus:border-slate-900 transition-colors placeholder:text-slate-300 bg-transparent"
                      />
                    </div>
                    <div className="flex gap-3 mt-10">
                      <button onClick={() => setSeminarStep(0)} className="px-5 py-3.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-400 hover:bg-slate-50 transition-colors">
                        ←
                      </button>
                      <button
                        disabled={!seminarData.email.trim()}
                        onClick={() => setSeminarStep(2)}
                        className="flex-1 bg-slate-900 text-white py-3.5 rounded-xl font-bold text-sm disabled:opacity-20 hover:bg-slate-700 transition-all flex items-center justify-center gap-2"
                      >
                        Continuer <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {seminarStep === 2 && (
                  <motion.div key="s2" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
                    <h3 className="font-serif text-3xl text-slate-900 mb-6 leading-tight text-center">Votre projet</h3>

                    <div className="space-y-6 overflow-y-auto max-h-[55vh] pr-1">
                      {/* Type d'événement */}
                      <div>
                        <p className="text-[10px] font-black tracking-[0.15em] text-slate-400 uppercase mb-2.5">Type d’événement</p>
                        <div className="flex flex-wrap gap-2">
                          {['Location de salle sèche', 'Journée d\'étude', 'Event', 'Mariage', 'Soirée cocktail', 'Location de chambres'].map(type => (
                            <button
                              key={type}
                              type="button"
                              onClick={() => toggleSeminarType(type)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                                seminarData.types.includes(type)
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              {type}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Nombre de personnes */}
                      <div>
                        <p className="text-[10px] font-black tracking-[0.15em] text-slate-400 uppercase mb-2.5">Nombre de personnes</p>
                        <div className="flex gap-2 flex-wrap">
                          {['< 10', '10 – 30', '30 – 60', '60+'].map(p => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setSeminarData(prev => ({ ...prev, pax: prev.pax === p ? '' : p }))}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                                seminarData.pax === p
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Budget */}
                      <div>
                        <p className="text-[10px] font-black tracking-[0.15em] text-slate-400 uppercase mb-2.5">Budget indicatif</p>
                        <div className="flex gap-2 flex-wrap">
                          {['< 5 000 €', '5 – 15 000 €', '15 – 30 000 €', '30 000 € +'].map(b => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setSeminarData(prev => ({ ...prev, budget: prev.budget === b ? '' : b }))}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                                seminarData.budget === b
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              {b}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Dates */}
                      <div>
                        <p className="text-[10px] font-black tracking-[0.15em] text-slate-400 uppercase mb-2.5">Date(s)</p>
                        <div className="space-y-2">
                          {seminarData.dates.map((d, i) => (
                            <div key={i} className="flex items-center gap-2">
                              <input
                                type="date"
                                value={d}
                                onChange={e => {
                                  const next = [...seminarData.dates];
                                  next[i] = e.target.value;
                                  setSeminarData(p => ({ ...p, dates: next }));
                                }}
                                className="flex-1 border-b border-slate-200 pb-2 text-sm focus:outline-none focus:border-slate-900 transition-colors bg-transparent text-slate-600"
                              />
                              {seminarData.dates.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setSeminarData(p => ({ ...p, dates: p.dates.filter((_, j) => j !== i) }))}
                                  className="text-slate-300 hover:text-red-400 transition-colors text-lg leading-none"
                                >×</button>
                              )}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => setSeminarData(p => ({ ...p, dates: [...p.dates, ''] }))}
                            className="text-[11px] font-bold text-slate-400 hover:text-slate-700 transition-colors flex items-center gap-1 mt-1"
                          >
                            <Plus className="w-3 h-3" /> Ajouter une date
                          </button>
                        </div>
                      </div>

                      {/* Notes libres */}
                      <div>
                        <p className="text-[10px] font-black tracking-[0.15em] text-slate-400 uppercase mb-2.5">Précisions (optionnel)</p>
                        <textarea
                          placeholder="Racontez-nous votre séjour idéal :)"
                          value={seminarData.notes}
                          onChange={e => setSeminarData(p => ({ ...p, notes: e.target.value }))}
                          rows={2}
                          className="w-full border-b border-slate-200 pb-2 text-sm focus:outline-none focus:border-slate-900 transition-colors placeholder:text-slate-300 bg-transparent resize-none leading-relaxed"
                        />
                      </div>
                    </div>

                    <div className="flex gap-3 mt-6">
                      <button onClick={() => setSeminarStep(1)} className="px-5 py-3.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-400 hover:bg-slate-50 transition-colors">
                        ←
                      </button>
                      <button
                        disabled={seminarData.types.length === 0 || seminarSending}
                        onClick={handleSeminarSubmit}
                        className="flex-1 bg-slate-900 text-white py-3.5 rounded-xl font-bold text-sm disabled:opacity-20 hover:bg-slate-700 transition-all flex items-center justify-center gap-2"
                      >
                        {seminarSending ? 'Envoi…' : 'Envoyer la demande'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </div>
  );
}