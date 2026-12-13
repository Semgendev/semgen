# Writes the "landing" namespace of messages/<lang>.json (run: py -3.12 scripts/landing-messages.py).
# The texts live here, one dict per language, so the 10 languages stay in step.
import json, sys

FR = {
  "meta": {"title": "SemGen Studio — Sous-titres animés et montage vidéo par l'IA", "description": "Sous-titres animés, montage automatique, b-roll et traduction en 108 langues. Transforme une vidéo brute en contenu prêt à publier pour TikTok, Reels et Shorts."},
  "nav": {"features": "Fonctionnalités", "examples": "Exemples", "how": "Comment ça marche", "faq": "Questions", "login": "Se connecter", "start": "Commencer gratuitement", "dashboard": "Mon espace", "menu": "Menu", "close": "Fermer le menu", "skip": "Aller au contenu"},
  "hero": {
    "badge": "Nouveau · Montage motion design par l'IA",
    "title": "Tes vidéos montées comme par un pro,",
    "titleAccent": "en un clic.",
    "subtitle": "Sous-titres animés, montage automatique, b-roll et traduction en 108 langues : SemGen transforme ta vidéo brute en contenu prêt à publier sur TikTok, Reels et Shorts.",
    "ctaPrimary": "Commencer gratuitement",
    "ctaSecondary": "Voir le résultat",
    "trust1": "10 crédits offerts",
    "trust2": "Sans carte bancaire",
    "trust3": "Rien à installer",
    "chipTranscription": "Transcription en 99 langues",
    "chipStyles": "40 styles animés",
    "chipEdit": "Montage automatique",
    "chipBroll": "B-roll placé par l'IA",
    "videoLabel": "Exemple de vidéo montée avec SemGen"
  },
  "beforeAfter": {"eyebrow": "Le résultat", "title": "Avant. Après.", "subtitle": "La même vidéo : brute, puis montée par SemGen. Glisse pour comparer.", "before": "Avant", "after": "Après", "handle": "Glisser pour comparer avant et après"},
  "stats": {"styles": "styles de sous-titres animés", "translate": "langues de traduction", "transcribe": "langues reconnues", "oneClick": "pour monter ta vidéo", "oneClickValue": "1 clic"},
  "showcase": {
    "eyebrow": "Exemples",
    "title": "Du motion design, pas juste des sous-titres",
    "subtitle": "Chaque phrase devient un moment fort. Voici ce que SemGen sait faire.",
    "items": {
      "captions": {"title": "Sous-titres éditoriaux", "text": "Le mot clé ressort en italique dans une boîte qui s'ouvre au bon moment."},
      "counter": {"title": "Chiffres qui comptent", "text": "Un montant devient un compteur lumineux qui défile."},
      "step": {"title": "Étapes claires", "text": "Chaque étape s'affiche dans une pastille élégante."},
      "map": {"title": "Cartes et trajets", "text": "Deux villes, un trajet qui se dessine, un avion qui le suit."},
      "repeat": {"title": "Effet d'insistance", "text": "Noir et blanc, cadre qui se resserre : le message frappe."},
      "page": {"title": "Pages graphiques", "text": "Une phrase clé en plein écran, avec des objets qui flottent."},
      "object": {"title": "Objets 3D", "text": "Un objet naît à côté de toi sur le bon mot."}
    }
  },
  "features": {
    "eyebrow": "Fonctionnalités",
    "title": "Tout pour des vidéos qui retiennent l'attention",
    "subtitle": "Un seul outil, du premier mot au fichier prêt à publier.",
    "captions": {"title": "40 styles de sous-titres animés", "text": "Des styles dignes d'After Effects, des polices premium et le mot fort mis en valeur. Chaque mot arrive pile au bon moment."},
    "transcription": {"title": "Transcription sans faute", "text": "L'IA reconnaît 99 langues et corrige les fautes toute seule. Tu changes un mot d'un geste."},
    "edit": {"title": "Montage automatique", "text": "Silences et hésitations coupés, zooms dynamiques, transitions : le rythme tient du début à la fin."},
    "broll": {"title": "B-roll au bon mot", "text": "Ajoute tes photos et tes clips : l'IA les place sur le mot juste, avec 12 mises en page animées."},
    "reframe": {"title": "Recadrage intelligent", "text": "Du 16:9 au 9:16 en un clic : le cadre suit la personne qui parle."},
    "translate": {"title": "Traduction en 108 langues", "text": "Les mêmes sous-titres, le même style, dans la langue de ton public. Arabe et hindi compris."},
    "clips": {"title": "Clips depuis un lien", "text": "Colle un lien YouTube : l'IA trouve les meilleurs moments et en fait des clips.", "badge": "Nouveau"},
    "export": {"title": "Export fidèle", "text": "La vidéo téléchargée est identique à l'aperçu. Aucune perte de qualité."},
    "light": {"title": "Fluide même en 4G", "text": "SemGen prépare une copie légère pour l'aperçu. L'original garde toute sa qualité pour l'export."}
  },
  "how": {
    "eyebrow": "Comment ça marche",
    "title": "Trois étapes, quelques minutes",
    "step1": {"title": "Importe ta vidéo", "text": "Depuis ton téléphone ou ton ordinateur, ou colle un lien."},
    "step2": {"title": "L'IA fait le montage", "text": "Transcription, correction, style, coupes, zooms et b-roll. Tu ajustes ce que tu veux."},
    "step3": {"title": "Télécharge et publie", "text": "Une vidéo prête pour TikTok, Reels et Shorts, dans le format qu'il te faut."}
  },
  "audience": {
    "eyebrow": "Pour qui",
    "title": "Pensé pour ceux qui publient souvent",
    "creators": {"title": "Créateurs de contenu", "text": "Publie plus, avec un rendu qui se démarque."},
    "business": {"title": "Entrepreneurs et e-commerce", "text": "Présente tes produits avec des vidéos qui vendent."},
    "coaches": {"title": "Formateurs et coachs", "text": "Des explications claires, avec étapes et chiffres animés."},
    "agencies": {"title": "Agences et monteurs", "text": "Livre plus vite, sans sacrifier la qualité."}
  },
  "faq": {
    "eyebrow": "Questions",
    "title": "Questions fréquentes",
    "q1": "C'est gratuit ?", "a1": "Tu reçois 10 crédits offerts à l'inscription, sans carte bancaire. Un crédit correspond à une minute de vidéo sous-titrée et exportée.",
    "q2": "Quelles langues sont prises en charge ?", "a2": "SemGen reconnaît 99 langues parlées, traduit tes sous-titres dans 108 langues, et son interface existe en 10 langues.",
    "q3": "Est-ce que ça marche sur téléphone ?", "a3": "Oui. SemGen fonctionne dans le navigateur de ton téléphone, de ta tablette ou de ton ordinateur. Rien à installer.",
    "q4": "Mes vidéos restent-elles privées ?", "a4": "Oui. Toi seul as accès à tes projets, et tes fichiers sont stockés de façon sécurisée.",
    "q5": "Quels formats puis-je exporter ?", "a5": "Vertical 9:16 pour TikTok, Reels et Shorts, mais aussi carré et horizontal. La vidéo exportée est identique à l'aperçu.",
    "q6": "Faut-il savoir monter des vidéos ?", "a6": "Non. Un clic suffit pour un montage complet. Si tu veux, tu peux tout ajuster : texte, style, coupes, position."
  },
  "cta": {"title": "Ta prochaine vidéo mérite mieux qu'un montage à la main.", "subtitle": "Essaie SemGen gratuitement : 10 crédits offerts, sans carte bancaire.", "button": "Commencer gratuitement"},
  "footer": {"tagline": "Le studio de montage vidéo par l'IA, pour les créateurs.", "product": "Produit", "legal": "Légal", "privacy": "Confidentialité", "terms": "Conditions d'utilisation", "rights": "Tous droits réservés.", "language": "Langue"}
}

EN = {
  "meta": {"title": "SemGen Studio — Animated captions and AI video editing", "description": "Animated captions, automatic editing, b-roll and translation into 108 languages. Turn a raw video into content ready for TikTok, Reels and Shorts."},
  "nav": {"features": "Features", "examples": "Examples", "how": "How it works", "faq": "FAQ", "login": "Log in", "start": "Start for free", "dashboard": "My workspace", "menu": "Menu", "close": "Close menu", "skip": "Skip to content"},
  "hero": {
    "badge": "New · AI motion design editing",
    "title": "Videos edited like a pro,",
    "titleAccent": "in one click.",
    "subtitle": "Animated captions, automatic editing, b-roll and translation into 108 languages: SemGen turns your raw video into content ready to post on TikTok, Reels and Shorts.",
    "ctaPrimary": "Start for free",
    "ctaSecondary": "See the result",
    "trust1": "10 free credits",
    "trust2": "No credit card",
    "trust3": "Nothing to install",
    "chipTranscription": "Transcription in 99 languages",
    "chipStyles": "40 animated styles",
    "chipEdit": "Automatic editing",
    "chipBroll": "B-roll placed by AI",
    "videoLabel": "Sample video edited with SemGen"
  },
  "beforeAfter": {"eyebrow": "The result", "title": "Before. After.", "subtitle": "The same video: raw, then edited by SemGen. Drag to compare.", "before": "Before", "after": "After", "handle": "Drag to compare before and after"},
  "stats": {"styles": "animated caption styles", "translate": "translation languages", "transcribe": "spoken languages recognised", "oneClick": "to edit your video", "oneClickValue": "1 click"},
  "showcase": {
    "eyebrow": "Examples",
    "title": "Motion design, not just captions",
    "subtitle": "Every sentence becomes a highlight. Here is what SemGen can do.",
    "items": {
      "captions": {"title": "Editorial captions", "text": "The key word stands out in italics, in a box that opens right on time."},
      "counter": {"title": "Figures that count", "text": "An amount becomes a glowing, rolling counter."},
      "step": {"title": "Clear steps", "text": "Each step shows up in an elegant pill."},
      "map": {"title": "Maps and routes", "text": "Two cities, a route that draws itself, a plane that follows it."},
      "repeat": {"title": "Emphasis effect", "text": "Black and white, a tightening frame: the message lands."},
      "page": {"title": "Graphic pages", "text": "A key sentence full screen, with floating objects."},
      "object": {"title": "3D objects", "text": "An object appears next to you on the right word."}
    }
  },
  "features": {
    "eyebrow": "Features",
    "title": "Everything for videos that hold attention",
    "subtitle": "One tool, from the first word to the file ready to post.",
    "captions": {"title": "40 animated caption styles", "text": "After Effects–grade styles, premium fonts and the key word highlighted. Every word lands right on time."},
    "transcription": {"title": "Flawless transcription", "text": "The AI recognises 99 languages and fixes mistakes on its own. Change a word in one gesture."},
    "edit": {"title": "Automatic editing", "text": "Silences and hesitations cut, dynamic zooms, transitions: the pace holds from start to finish."},
    "broll": {"title": "B-roll on the right word", "text": "Add your photos and clips: the AI places them on the right word, with 12 animated layouts."},
    "reframe": {"title": "Smart reframing", "text": "From 16:9 to 9:16 in one click: the frame follows the person speaking."},
    "translate": {"title": "Translation into 108 languages", "text": "The same captions, the same style, in your audience's language. Arabic and Hindi included."},
    "clips": {"title": "Clips from a link", "text": "Paste a YouTube link: the AI finds the best moments and turns them into clips.", "badge": "New"},
    "export": {"title": "Faithful export", "text": "The downloaded video is identical to the preview. No loss of quality."},
    "light": {"title": "Smooth even on 4G", "text": "SemGen makes a light copy for the preview. The original keeps its full quality for export."}
  },
  "how": {
    "eyebrow": "How it works",
    "title": "Three steps, a few minutes",
    "step1": {"title": "Import your video", "text": "From your phone or computer, or paste a link."},
    "step2": {"title": "The AI edits it", "text": "Transcription, correction, style, cuts, zooms and b-roll. Adjust anything you like."},
    "step3": {"title": "Download and post", "text": "A video ready for TikTok, Reels and Shorts, in the format you need."}
  },
  "audience": {
    "eyebrow": "Who it's for",
    "title": "Built for people who post often",
    "creators": {"title": "Content creators", "text": "Post more, with a look that stands out."},
    "business": {"title": "Entrepreneurs and e-commerce", "text": "Show your products with videos that sell."},
    "coaches": {"title": "Trainers and coaches", "text": "Clear explanations, with animated steps and figures."},
    "agencies": {"title": "Agencies and editors", "text": "Deliver faster without giving up quality."}
  },
  "faq": {
    "eyebrow": "FAQ",
    "title": "Frequently asked questions",
    "q1": "Is it free?", "a1": "You get 10 free credits when you sign up, no credit card needed. One credit is one minute of captioned, exported video.",
    "q2": "Which languages are supported?", "a2": "SemGen recognises 99 spoken languages, translates your captions into 108 languages, and its interface is available in 10 languages.",
    "q3": "Does it work on a phone?", "a3": "Yes. SemGen runs in the browser of your phone, tablet or computer. Nothing to install.",
    "q4": "Do my videos stay private?", "a4": "Yes. Only you can access your projects, and your files are stored securely.",
    "q5": "Which formats can I export?", "a5": "Vertical 9:16 for TikTok, Reels and Shorts, plus square and landscape. The exported video is identical to the preview.",
    "q6": "Do I need editing skills?", "a6": "No. One click gives you a complete edit. If you want, you can adjust everything: text, style, cuts, position."
  },
  "cta": {"title": "Your next video deserves better than editing by hand.", "subtitle": "Try SemGen for free: 10 free credits, no credit card.", "button": "Start for free"},
  "footer": {"tagline": "The AI video editing studio for creators.", "product": "Product", "legal": "Legal", "privacy": "Privacy", "terms": "Terms of use", "rights": "All rights reserved.", "language": "Language"}
}

TEXTS = {"fr": FR, "en": EN}
try:
    from landing_messages_more import MORE  # the 8 other languages
    TEXTS.update(MORE)
except ImportError:
    pass

for lang in ["en", "fr", "es", "pt", "de", "it", "tr", "sw", "ar", "hi"]:
    path = f"messages/{lang}.json"
    data = json.load(open(path, encoding="utf-8"))
    data["landing"] = TEXTS.get(lang, EN)
    open(path, "w", encoding="utf-8").write(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
print("landing messages written:", ", ".join(sorted(TEXTS)))
