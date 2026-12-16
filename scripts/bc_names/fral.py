"""Name rules for Français langue seconde - immersion (French Immersion).

The Ministry's English wording is named in English, like every other list
(docs/decisions/2026-12-15-french-immersion-in-the-bank.md).

See scripts/bc_names/README.md for how a rule is written.
"""

COURSES = [
    "FRAL8", "FRAL9", "FRAL10", "FRALCL11", "FRALCO11", "FRALLC11", "FRALMC11",
    "FRAL12", "FRALCL12", "FRALCO12", "FRALLC12", "FRALMC12",
]

RULES = [
    # Exploring and reflecting, grade 8
    (r"^Analyze a text in order to explore its various interpretations", "Text Interpretations"),
    (r"^Analyze the fantasy elements", "Fantasy in Legends"),
    (r"^Highlight and compare different perspectives", "Text Perspectives"),
    (r"^Situate a play", "Context of a Play"),
    (r"non-verbal elements play", "Non-Verbal Elements"),
    (r"explicit and implicit meanings", "Implicit Meaning"),
    (r"^Assess the reliability and accuracy of information", "Source Reliability"),

    # Exploring and reflecting, grade 9
    (r"linguistic and cultural variety", "Cultural Variety"),
    (r"cultural values and symbols", "Values & Symbols"),
    (r"^Analyze and synthesize a message", "Message Synthesis"),
    (r"questioning one.s knowledge and assumptions", "Self-Questioning"),
    (r"^Compare the messages, points of view and intentions", "Author Comparison"),
    (r"^Identify the characteristics of the texts", "Text Characteristics"),
    (r"literal meaning and figurative meaning", "Figurative Meaning"),
    (r"define a character.s personality", "Character Elements"),

    # Exploring and reflecting, grade 10
    (r"^Analyze the communication strategies used by the sender", "Sender Strategies"),
    (r"^Examine the roles of stories", "Roles of Stories"),
    (r"abstract notions and concrete notions", "Abstract & Concrete"),
    (r"context of a work and its author", "Context of a Work"),
    (r"themes and poetic elements", "Theme Identification"),
    (r"^Analyze the plot", "Plot & Character"),

    # Explore and reflect, grades 11 and 12: identity, culture and context
    (r"^Use (their )?language and cultural knowledge", "Francophone Identity"),
    (r"contexts in oral communication", "Oral Contexts"),
    (r"contexts and adapt their communication style", "Context Adaptation"),
    (r"social, historical, and cultural contexts", "Contexts of Texts"),
    (r"^Interact with Francophones", "Francophone Contact"),
    (r"^(Examine|Comment on) (diverse|various) points of view", "Points of View"),
    (r"roles that stories and the oral tradition play", "Oral Tradition"),
    (r"role (that )?bilingualism plays", "Role of Bilingualism"),

    # Explore and reflect, grades 11 and 12: reading and viewing
    (r"images in cinematographic works", "Film Interpretation"),
    (r"images in the media", "Media Interpretation"),
    (r"^Interpret a text to identify", "Implicit Messages"),
    (r"^Compare their personal values", "Values Comparison"),
    (r"problem statement", "Problem Statement"),
    (r"type and intention of (a text|texts)", "Type & Intention"),
    (r"critical (mind|thinking), clarity, and coherence", "Critical Response"),
    (r"acquisition of new knowledge", "Knowledge Evaluation"),
    (r"role of characters in a text", "Character Roles"),
    (r"^Apply appropriate strategies in a variety of contexts", "Text Strategies"),
    (r"relevance, accuracy, and reliability of texts", "Text Reliability"),
    (r"principles of digital citizenship", "Digital Citizenship"),
    (r"^Analyze the symbolism", "Symbolism Analysis"),
    (r"common threads and diverging elements", "Common Threads"),
    (r"^Analyze the stylistic devices", "Stylistic Devices"),

    # Creating and communicating, grade 8
    (r"^Respond critically", "Critical Response"),
    (r"^Summarize a text by reformulating", "Text Summary"),
    (r"^Create a character profile", "Character Profile"),
    (r"arguments and counter-arguments", "Argumentation"),
    (r"^Select quotations", "Quotation Use"),
    (r"^Organize ideas logically", "Idea Organization"),
    (r"revision strategies", "Revision Strategies"),

    # Creating and communicating, grade 9
    (r"^Communicate orally in a spontaneous", "Oral Communication"),
    (r"evoking feelings or emotions", "Evoking Emotions"),
    (r"value of tenses", "Tense Use"),
    (r"^Write texts that follow the specific structures", "Text Structures"),
    (r"^Apply strategies for enriching a text", "Text Enrichment"),

    # Creating and communicating, grade 10
    (r"variety of expressions and (the )?presentation formats", "Presentation Formats"),
    (r"^Develop own writing style", "Writing Style"),
    (r"^Adapt the register", "Register Adaptation"),
    (r"^Use poetic elements", "Poetic Elements"),
    (r"^Further refine the message", "Message Refinement"),

    # Create and communicate, grades 11 and 12: speaking and discussion
    (r"^Sustain a (spontaneous )?discussion", "Sustained Discussion"),
    (r"^Moderate a discussion", "Moderated Discussion"),
    (r"^Persuade or convince", "Persuasion"),
    (r"styles of elocution|elocution styles", "Elocution Styles"),
    (r"^Apply active listening", "Active Listening"),
    (r"enrich oral expression", "Oral Expression"),
    (r"^Nuance their opinions", "Nuanced Opinions"),
    (r"^Correct themselves spontaneously", "Self-Correction"),

    # Create and communicate, grades 11 and 12: writing and sources
    (r"^Paraphrase ideas", "Paraphrasing"),
    (r"^Synthesize ideas and information", "Idea Synthesis"),
    (r"^Summarize ideas and information", "Idea Summary"),
    (r"^(Substantiate|Support) (their|a) message", "Message Support"),
    (r"writing styles", "Writing Styles"),
    (r"writing processes and design (methods|processes)", "Writing Processes"),
    (r"applying enrichment strategies", "Text Enrichment"),
]
