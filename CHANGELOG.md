# Journal des versions

Toutes les versions publiées du jeu. Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), numérotation `MAJEUR.MINEUR.CORRECTIF` (voir CLAUDE.md § 9). Tant que la version commence par `0.`, le contenu, l'équilibrage et la sauvegarde peuvent encore changer.

## [0.6.7] — 2026-12-26

Retours de jeu : la Faille, les zones des boss, le portail du duel. Les sauvegardes de la 0.6.6 sont reprises.

### Modifié

- **Faille et Gouffre** : crevasses bien plus fines et plus sombres, elles ne cachent plus l'écran. La zone qui blesse est deux fois moins large : elle correspond à ce qu'on voit.
- **Duplicateur** : il n'ajoute plus de crevasse à la Faille ni au Gouffre.
- **Zones d'attaque des boss** plus visibles : contour sombre, bord plus gros, fond qui se remplit jusqu'au coup. Le regard de l'Œil montre maintenant la vraie largeur de son rayon pendant qu'il vise. Les zones touchées ne changent pas.
- **Portail du duel** : une grande porte debout, par-dessus la horde, avec son nom et le temps restant ; la flèche au bord de l'écran porte aussi son nom.

## [0.6.6] — 2026-12-26

Correctif. Les sauvegardes de la 0.6.5 sont reprises.

### Corrigé

- **Haches** : elles ne revenaient jamais quand tu courais plus vite qu'elles (Célérité au maximum, surtout avec la Hache du bourreau). Elles accélèrent maintenant quand elles prennent du retard.

## [0.6.5] — 2026-12-26

Retours de jeu : armes rares, nouveaux visuels et nouveaux sons. Les sauvegardes de la 0.6.4 sont reprises.

### Modifié

- **Armes rares** : elles arrivent maintenant au niveau 1 (5 avant).
- **Prisme et Aurore** : ils touchent toutes les 0,4 s (0,25 avant), et leurs dégâts baissent un peu (×0,6 → ×0,55).
- **Nouveau fond d'accueil** : les montagnes du monde du Prince des démons, sous une éclipse.
- **Focalisé et Zénith** : le gros rayon reste allumé tant qu'il y a quelqu'un à portée. Il pivote vers sa cible au lieu de sauter d'un ennemi à l'autre, et brûle tout ce qu'il balaie.
- **Trait arcanique redessiné**, chaque forme selon son nom : éclat de cristal qui sème des runes, longue pointe de lumière pour le Trait perçant (une petite Lance du néant bleue), cristal fêlé pour le Trait éclaté, vraie fusée et bouquets pour le Feu d'artifice.
- **Aura de givre et Zéro absolu redessinés** : le sol gèle depuis le bord ; un cristal de neige géant et des pics de glace pour le Zéro absolu, et les ennemis gelés sont pris dans la glace.
- **Sons des armes rares refaits**, plus doux : le Rayon prismatique bourdonne en continu tant qu'il brûle, et presque toutes leurs mutations et super mutations ont maintenant les leurs.
- **Crans de niveau** : une arme sans mutation n'en montre plus que 6. Les niveaux 7 et 8 apparaissent une fois l'arme mutée.

### Corrigé

- L'objet lâché par un coffre restait caché derrière le coffre ouvert.
- Profil : le détail d'une arme dépassait de l'écran.

## [0.6.4] — 2026-12-26

Un nouvel écran pour choisir sa partie. Les sauvegardes de la 0.6.3 sont reprises.

### Modifié

- **Choix de la partie** redessiné : une salle du donjon et ses deux portes, « Normal » et « Malédiction ». Ton dernier perso marche vers celle que tu survoles, et elle s'ouvre : de la lumière d'un côté, les yeux de la horde de l'autre, plus nombreux à chaque cran. Ton meilleur temps et tes victoires sont rappelés sous la porte normale.

## [0.6.3] — 2026-12-26

Le **Prince des démons** devient un vrai boss final, et le **Marteau sismique** profite enfin du Duplicateur. Les sauvegardes de la 0.6.2 sont reprises.

### Ajouté

- **Run de malédiction** : au clic sur « Jouer », tu choisis une partie normale ou la run. Elle commence au cran I, chaque victoire ouvre le suivant jusqu'au IV, et mourir (ou quitter) ramène au cran I. Les bonus de la Boutique n'y comptent pas. Elle remplace le choix du cran avant la partie : les parties normales sont maintenant sans malédiction.
- **Prince des démons, 6 nouveaux sorts** : Harpon, Mur de l'abîme, Faux du vide, Reflets, Trou noir et Jugement. Tous sont annoncés, donc esquivables.
- **Il se relève** : à 0 PV, une fois, il revient avec la moitié de sa vie, frappe 1,5 fois plus fort et enchaîne ses sorts bien plus vite.

### Modifié

- **Prince des démons** : 110 000 PV (80 000 avant), plus rapide, et moins de répit entre deux attaques.

- **Marteau sismique** : chaque niveau de Duplicateur ajoute une onde, et elles partent tout autour de toi. Un ennemi n'est touché qu'une fois par coup.
- **Ses mutations** (Séisme, Faille et leurs super mutations) : un cercle ou une crevasse de plus, seulement avec le Duplicateur au niveau max. Le cercle en plus fait 50 % des dégâts.
- **Fléau** : −32 % de dégâts, mutations et super mutations comprises. L'**Hydre** perd encore 25 %, mais monte à 12 têtes au lieu de 9.
- **Fléau, nouveau visuel** : boule à piques, boule de fonte rouillée (Boule de démolition), roche en feu (Comète), trois molosses enchaînés (Fléau à trois têtes), têtes de serpent au bout de longs cous (Hydre).
- **Hache de lancer** : −20 % de dégâts, mutations et super mutations comprises. Pour la **Hache du bourreau** et la **Guillotine**, le Duplicateur ajoute 1 hache au niveau 2 et 2 au niveau 4 (4 avant).
- **Boss** : +10 % de dégâts, sur toutes leurs attaques.
- **Percée céleste** : le Duplicateur ajoute 1 rebond par coup au niveau 2, 2 au niveau 4 (7 au lieu de 5).
- **Faille et Gouffre** : nouveau visuel. La Faille ouvre une crevasse de lave d'où jaillissent des flammes, le Gouffre un abîme violet qui aspire.
- **Séisme et Cataclysme** : nouveau visuel. Le sol casse en dalles, des blocs de pierre se dressent au passage de l'onde et des jets sortent du bord ; doré pour le Séisme, turquoise pour le Cataclysme. Chacun a son propre son.
- **Orbes runiques** : nouveau visuel, et chaque forme a son univers. Pierres gravées de runes, sphères d'améthyste gravées d'un sceau (Orbes géants), planètes et lunes autour de toi, le soleil (Système solaire), boules de foudre reliées par des éclairs (Tempête d'orbes), grand cercle de runes (Ceinture runique). Nouveaux sons, bien plus discrets.
- **Estoc et Percée céleste** : nouveau visuel. Une lance d'énergie traverse la horde et ses ondes montrent la zone touchée ; la Percée céleste perce des halos de lumière.
- **La Faille s'entend** : le sol se déchire quand elle s'ouvre, puis se referme en grondant.
- **Malédiction IV** : tuer le boss de 20:00 ne donne plus la victoire. Il faut aussi vaincre ce qui dort sous la crypte ; la victoire, puis le sans fin, arrivent à partir de 25:00.
- **Éveil** : il se débloque dès que ce boss tombe, dans la partie en cours. Si ton arme est prête (super mutation, niveau 8, enchantée), elle s'éveille tout de suite.
- Les cartes et le menu pause affichent le nombre d'ondes ou de cercles du Marteau.

## [0.6.2] — 2026-12-26

Les **ronces** calmées et rangées au sol. Les sauvegardes de la 0.6.1 sont reprises.

### Modifié

- **Champ de ronces** moins fort et moins envahissant : dégâts −25 %, ronces de 9 s → 7,2 s, et le Duplicateur n'en ajoute plus que la moitié (comme pour les Mines). La **Forêt vivante** fait repousser 8 ronces au plus, au lieu de 12, et immobilise 0,75 s au lieu de 1,5 s, avec 2,5 s de répit au lieu de 1,5 s.

### Corrigé

- Les ronces passaient devant l'XP, l'or et les zones des autres armes : elles sont maintenant dessinées avec le sol.
- Menu pause : chaque bonus de passif dit de quoi il parle (« dégâts +80 % » au lieu de « +80 % »), et la régénération de la Vitalité est affichée.

## [0.6.1] — 2026-12-26

Retours de jeu sur la 0.6.0 : les **armes rares** et le **corps à corps** valent enfin le coup. Les sauvegardes de la 0.6.0 sont reprises.

### Modifié

- **Rayon prismatique** : il traverse tout sur sa ligne, garde sa charge quand il change de cible, et les ennemis touchés prennent 20 % de dégâts en plus de toutes tes armes. Le Prisme lance 3 rayons sur 3 cibles, le Focalisé devient un rayon géant.
- **Faux des âmes** : elle libère aussi des âmes quand tes autres armes tuent près de toi, une âme qui tue en libère une autre, et ses dégâts montent toute la partie (+1 % toutes les 25 âmes).
- **Visuel du Rayon** : chaque petit rayon a sa couleur, et les gros rayons ondulent au lieu d'être des rectangles.
- **Armes de corps à corps** plus fortes : Épée, Aura ardente, Fléau, Chausse-trapes et un peu les Orbes. En plus, elles font +20 % de dégâts aux ennemis à moins de 100 px de toi.
- **L'Épée fait des coups critiques** : 15 % de chances de doubler ses dégâts, 25 % au niveau 5, mutations comprises.
- **Visuel de l'Épée et du Tourbillon** plus léger : on voit la horde à travers.
- **Écran de fin** en deux temps : d'abord ce que tu débloques, puis un bilan plus court et plus lisible.

### Corrigé

- Des ennemis tués par le Rayon mouraient sans qu'on voie le rayon les toucher.
- Certains rayons du Prisme semblaient ne pas se diviser.
- Les cartes des niveaux 7 et 8 annonçaient une perte sur une arme enchantée (Frénésie, Gigantisme).

## [0.6.0] — 2026-12-24

L'arsenal est complet : **4 nouvelles armes**, dont 2 **armes rares** que seuls les boss lâchent, 2 passifs, et l'**Éveil**, la forme ultime des super mutations. Les sauvegardes de la 0.5 sont reprises. L'équilibrage des nouveautés n'est pas encore réglé : dis-moi ce qui te paraît trop fort ou trop faible.

### Ajouté

- **Marteau sismique** (physique) : une onde de choc qui roule vers l'ennemi le plus proche. Mutations : Séisme et Faille.
- **Fléau** (magique) : une boule au bout d'une chaîne, qui frappe plus fort quand tu changes de direction. Mutations : Boule de démolition et Fléau à trois têtes.
- **Armes rares** : chaque boss tué a 10 % de chances d'en laisser une, au plus une par partie. Un grand rayon tombe, marche sur la relique pour la prendre, ou l'échanger si tes 5 places sont pleines.
  - **Rayon prismatique** (Lumière) : un rayon continu qui se divise et monte en puissance sur la même cible.
  - **Faux des âmes** (Ténèbres) : chaque ennemi qu'elle tue libère une âme qui en poursuit un autre.
- **Lumière et Ténèbres** : deux types de dégâts auxquels aucun ennemi ne résiste. La Lumière frappe plus fort les élites et les boss, les Ténèbres tous les autres.
- **8 super mutations** pour ces 4 armes : Cataclysme, Gouffre, Comète, Hydre, Aurore, Zénith, Armée des morts et La Faucheuse.
- **Éveil** : la forme ultime de chacune des 24 super mutations, avec un effet en plus. Il se débloque en battant le boss secret ; ensuite, il faut une arme au niveau 8, avec sa super mutation et un enchantement.
- **Carapace** (armure et résistance magique) et **Ferveur** (ulti plus rapide) : 2 passifs, avec leurs enchantements **Garde** (bloque un gros coup) et **Catalyse** (les kills chargent plus vite l'ulti).
- **Malédiction affichée** pendant la partie, et détaillée dans le menu pause.
- **Bestiaire** : les nouvelles armes et les Éveils.

### Modifié

- **Plus d'ennemis avec le temps** : +2 % d'apparitions par minute, et +5 % par cran de malédiction.
- **Sans fin** plus dur : PV, dégâts et nombre d'ennemis +50 % toutes les 2 minutes, cumulés. Leur vitesse monte aussi sans jamais s'arrêter, de moins en moins vite.
- **Trait arcanique** renforcé, surtout au niveau 5 et avec ses mutations. **Hache de lancer** −15 % de dégâts, **Éclair en chaîne** −25 %.
- **Aura ardente** : nouveau visuel, un sol fissuré et des traînées de feu.
- **12 icônes** refaites : on les confondait avec d'autres.
- **Cartes plus claires** : textes réécrits, une info par ligne, gains en vert et pertes en rouge.

### Corrigé

- Célérité et Hâte annonçaient le double de leur vrai bonus à partir du niveau 6.
- Les noms trop longs dépassaient de leur carte.

## [0.5.2] — 2026-12-23

De quoi relancer des parties une fois le jeu gagné : 4 **malédictions**, une **apparence** par perso, et au dernier cran une **crypte** qui mène au plus gros boss du jeu. Contient la 0.5.1, jamais publiée seule. Les sauvegardes de la 0.5.0 sont reprises.

### Ajouté

- **Malédictions** : 4 crans à choisir avant la partie, qui s'additionnent (ennemis plus résistants, coups plus forts, ennemis plus rapides, boss plus résistants) et rapportent plus d'or, jusqu'à +75 %. Gagner à un cran débloque le suivant ; tes victoires passées comptent pour le premier.
- **8 apparences**, une par perso : gagne une partie avec lui, puis choisis-la sous sa carte. Visuel seulement.
- **La crypte** (malédiction IV) : elle apparaît à 6:00, une flèche y mène. Réussis les défis des 3 sanctuaires, trouve la clé dans un des coffres scellés, puis reviens faire le rituel en sans fin, une fois l'Œil vaincu.
- **Prince des démons** : le boss secret, en 3 phases, sur une île qui s'effondre. Le combat vient après la victoire : mourir contre lui ne te la retire pas. +500 or si tu le bats.
- **Mimique** : un nouvel ennemi, caché dans des coffres. Sa fiche et celle du Prince sont au Bestiaire.

### Modifié

- L'écran « Choisis ton perso » est un peu resserré pour laisser la place aux apparences.

## [0.5.0] — 2026-12-23

Chaque perso a maintenant ses propres stats, ses bonus et un **ulti**. Les persos et les armes s'achètent avec l'or, tu choisis ton arme de départ, et un **Bestiaire** garde tout ce que tu as découvert. Les sauvegardes de la 0.4 sont reprises.

### Ajouté

- **Ultis** : un par perso, lancé avec Espace ou le bouton en bas à gauche. La jauge se remplit avec le temps, plus vite avec les kills. Barrage arcanique, Nova solaire, Rempart runique, Danse des lames, Ciel de flèches, Rage, Champ de mines et Jugement.
- **Stats et bonus par perso** : PV, vitesse, armure, résistance magique, un bonus de type (physique ou magique) et un bonus de famille d'armes, affichés sur sa carte.
- **Arme de départ au choix** : 4 armes parmi celles que tu as débloquées, dont celle de prédilection du perso.
- **Bestiaire** au menu principal : ennemis, armes (avec mutations et super mutations) et passifs (avec enchantements), révélés au fil des parties.
- **Règles débloquées par des exploits** : **Bannir** (tuer la Bête de feu : retire une carte du tirage, 2 fois par partie), **Relance bonus** (gagner un duel) et **4e carte** au level up (gagner avec 3 persos différents ; se coupe dans les Options). À suivre dans l'onglet « Déblocages » du Profil, annoncées sur l'écran de fin.
- **6 bonus de Boutique** : relances, régénération, armure, résistance magique, Ferveur (ulti plus rapide) et Fortune (plus d'or).
- **Sauvegarde** : onglet du Profil pour copier ta sauvegarde, en charger une ou revenir à la précédente.

### Modifié

- **Les persos et les armes s'achètent avec l'or** ; les défis sont retirés. Les persos déjà débloqués et les armes déjà jouées le restent.
- Une arme pas encore débloquée ne sort plus au level up.
- **Pyromancien**, **Runiste** et **Tempêtiste** ont leurs propres couleurs.
- Les dégâts que tu reçois sont physiques ou magiques : ton armure et ta résistance magique les réduisent.

## [0.4.0] — 2026-12-04

La partie dure maintenant **20 minutes** (les 10 premières ne changent pas) : nouveaux ennemis, 2 nouveaux boss, un duel facultatif à 15:00 qui donne une **super mutation**, les **enchantements**, des objets rares dans les coffres, et le build visible dans le menu pause.

### Ajouté

- **Partie de 20 min** : de nouvelles vagues de 10:00 à 20:00, des rushs et 4 nouvelles élites. La victoire demande de tuer le boss de 20:00 ; le sans fin commence après.
- **6 nouveaux ennemis** : le **Blindé** (golem, il faut de la magie), le **Chargeur** (charge annoncée par des chevrons), le **Kamikaze** (allume sa mèche près de toi puis explose : écarte-toi), l'**Essaim** (paquets de petits démons très rapides), le **Diviseur** (se coupe en deux à sa mort) et le **Chaman** (garde ses distances et lance des boules à esquiver).
- **4 nouvelles élites** avec leurs propres attaques : Chaman, Chargeur, Kamikaze (laisse des flammes au sol) et Diviseur élites.
- **2 nouveaux boss** : la **Bête de feu** à 12:30 (traînée de flammes, bond, souffle de feu qui te suit) et l'**Œil** à 20:00 (charge et rayon qui te vise puis se fige).
- **Duel à 15:00** : un portail s'ouvre pendant 60 s. Dedans, un 1 contre 1 contre le **Champion**, sans horde (dehors, tout est figé). Perdu, la partie s'arrête ; gagné, une de tes armes mutées reçoit sa **super mutation**.
- **16 super mutations**, une par mutation, chacune avec son effet démesuré (Lance du néant, Feu d'artifice, Baliste, Ciel de flèches, Ogive, Forêt vivante, Tempête de fer, Guillotine, Jugement, Surcharge, Zéro absolu, Cœur de soleil, Système solaire, Ceinture runique, Ouragan d'acier, Percée céleste).
- **Enchantements** : un passif au niveau max donne une carte « Enchantement » qui ajoute un effet à l'arme de ton choix (Critique, Écho, Vampirisme, Étourdissement, Brise-armure…). Un par arme.
- **Objets rares** dans les coffres (après 1:00) : Sablier (fige les ennemis), Bourse (+20 or), Bombe (vide l'écran) et Aimant (toutes les gemmes viennent à toi).
- **Niveaux 7 et 8** des armes mutées (disponibles après 10:00) et passifs jusqu'au niveau 8.
- **Ton build dans le menu pause** : chaque arme avec ses stats, sa mutation, son enchantement et sa part des dégâts, et chaque passif.
- Profil : enchantements et super mutations dans l'historique des parties et dans les stats de chaque arme.

### Modifié

- **5 armes et 5 passifs** au maximum (4 avant).
- Cartes de level up en **stats seulement**, une par ligne.
- **Profil** refait : cumuls en grosses tuiles, détail de chaque arme en tableau.
- **Gemmes d'XP** toutes de la même petite taille (on les distingue à la couleur) ; seule celle d'un boss reste grosse.
- Les coffres sont visés par les armes qui visent (Trait, Arc, Estoc, Éclair…).
- Courbe d'XP adoucie après le niveau 10.
- **Orbes runiques** +75 % de dégâts ; **Orbes géants** plus forts (pénétration 60) ; **Estoc** plus large et plus rapide ; **Haches jumelles** : 6 haches tout autour ; **Mines** : moins de mines par pose avec le Duplicateur, pour rester lisible.
- Les élites ne sont plus bousculées comme un ennemi normal quand tu marches dedans.

### Corrigé

- Les haches en vol restaient loin derrière après le duel.

## [0.3.7] — 2026-11-27

Retours de jeu sur la 0.3.6 : Profil plus complet (détail des mutations), Boutique avec icônes, nombres lisibles, boss de 9:00 plus résistant et correction des flammes des Mines.

### Ajouté

- **Détail des mutations** dans le Profil : un clic sur une arme montre ses stats sans mutation et avec chacune de ses 2 mutations (parties, kills, dégâts, dégâts par partie). Ce qui est fait avant la mutation compte « sans mutation », le reste pour la mutation. Compté à partir de cette version.

### Modifié

- Plus aucune touche écrite à l'écran (« Retour (Échap) », « Rejouer (R) », touches 1-2-3 des cartes…) : les raccourcis marchent toujours.
- **Boss de 9:00** plus résistant : 60 d'armure physique et de résistance magique (30 avant). Les boss du sans fin et du menu de test le suivent.
- **Flèche lourde** dessinée 2 fois plus grande (la zone touchée ne change pas).
- **Boutique** refaite : une icône par bonus, des crans pour les rangs achetés, et l'écran tient en entier.
- Les grands nombres sont espacés partout (1 000 au lieu de 1000) : Profil, écran de fin, HUD, Boutique, défis des persos, nombres de dégâts.

### Corrigé

- Les flammes des Mines disparaissaient d'un coup quand beaucoup de mines étaient posées (avec le Duplicateur) : une nouvelle mine prenait leur place.

## [0.3.6] — 2026-11-27

Première version publiée depuis la 0.3.0 : elle contient aussi la 0.3.5 (4 nouveaux persos), ainsi que des armes refaites (Mines, Orage, Arc continu, Fournaise), la mort du perso, les coffres, l'historique des parties et de nouvelles icônes.

### Ajouté

- **Historique des 5 dernières parties** dans le Profil (onglet « Dernières parties ») : perso, résultat, temps, niveau, kills, or, armes et passifs de chaque partie.

### Modifié

- **Haches jumelles** un peu plus fortes (dégâts ×0,9 au lieu de ×0,8), et lancées sous forme de petites haches doubles.
- **Icônes** plus faciles à distinguer : Hache de lancer, Champ de ronces, Aura de givre, Haches jumelles, Hache du bourreau, Orbes géants et Tempête d'orbes.
- **Profil** refait en 2 onglets, avec l'icône de chaque arme : il tient enfin à l'écran avec les 8 armes.
- **Mines refaites** : une mine met 0,5 s à s'armer (elle saute derrière toi, dans la horde qui te suit), puis explose plus large (90 px) et plus fort (×5), avec une vraie boule de feu (pack Pixel Spells: Inferno) et un gros « boum », et **laisse des flammes au sol pendant 3 s** qui brûlent tout ce qui passe dedans. Les mines durent aussi 2 fois plus longtemps.
- **Arc continu** : les sauts vont beaucoup plus loin (450 px), mais un long saut fait perdre plus de dégâts ; +2 sauts au lieu de +3.
- **Orage** plus fort : 5 foudres par décharge au lieu de 2, et chacune laisse une zone électrique au sol pendant 1,5 s. Les foudres ne lancent plus de chaîne.
- **Mort du perso** : à 0 PV, tout se fige un instant et ton perso rétrécit jusqu'à disparaître avant l'écran de fin.
- Le mobilier cassable devient un **coffre**, qui s'ouvre quand tu le casses.
- **Duplicateur** : il ajoute maintenant une zone de plus à chaque pose des Chausse-trapes, des Mines et du Champ de ronces.

## [0.3.5] — 2026-11-27 (pas publiée seule : sortie avec la 0.3.6)

4 nouveaux persos, un par nouvelle arme, et les retours de jeu de la 0.3 (sons des nouvelles armes, Arc continu, ronces, nouveaux effets). La 0.3.1 n'a pas été publiée à part : son contenu est ici.

### Ajouté

- **4 nouveaux persos**, chacun avec une des nouvelles armes de départ : **Archère** (Arc), **Berserker** (Hache de lancer), **Piégeuse** (Chausse-trapes) et **Tempêtiste** (Éclair en chaîne). Ils se débloquent par un défi fait avec leur arme, affiché sur leur carte.
- L'écran de choix du perso passe à 8 cartes, sur 2 rangées (touches 1 à 8).
- **Sons des nouvelles armes** : grésillement électrique de l'Éclair en chaîne, tonnerre de l'Orage, sifflement de la Hache qui tourne, corde de l'Arc, pointes qui sortent de terre, impacts métalliques. Avant, elles reprenaient le « piou » du Trait arcanique.

### Modifié

- **Arc continu** moins fort : +3 sauts au lieu de +4, et chaque saut perd 8 % des dégâts (avant : aucune perte).
- **Fournaise** plus forte : +40 % de dégâts, onde 20 % plus grande, et une onde toutes les 1,2 s au lieu de 1,5 s.
- **Fournaise** : l'onde de feu est maintenant un vrai anneau de flammes qui s'élargit jusqu'à sa portée (effet du pack Pixel Spells: Inferno, Odd Jelly Games).
- **Champ de ronces** plus lisible : des buissons de ronces remplissent toute la zone qui ralentit.
- **Chausse-trapes** : juste avant de disparaître, un grand pic sort et frappe fort tous les ennemis dans la zone (30 dégâts au niveau 1).
- Nouveaux effets (packs Pixel Spells, Odd Jelly Games) : éclairs bleus de l'Éclair en chaîne, foudre de l'Orage, pointes d'os des Chausse-trapes.

## [0.3.0] — 2026-11-23

Stats avancées et arsenal : les armes sont physiques ou magiques, des ennemis résistent à l'un des deux, et 4 nouvelles armes.

### Ajouté

- **4 nouvelles armes**, chacune avec 2 mutations :
  - **Arc** (physique) : une flèche rapide qui porte loin et traverse 2 ennemis. Mutations **Flèche lourde** (perce les blindés) et **Volée** (5 flèches en éventail).
  - **Hache de lancer** (physique) : elle part vers l'ennemi le plus proche et **revient vers toi**, en frappant à l'aller et au retour. Mutations **Haches jumelles** et **Hache du bourreau**.
  - **Chausse-trapes** (physique) : des pointes posées au sol sous toi, qui blessent ce qui marche dessus. Mutations **Mines** (explosent au premier ennemi) et **Champ de ronces** (ralentissent).
  - **Éclair en chaîne** (magique) : frappe l'ennemi le plus proche puis saute de proche en proche. Mutations **Orage** (la foudre tombe aussi au hasard) et **Arc continu** (plus de sauts, sans perte).
- **Dégâts physiques et magiques** : chaque arme a son type, affiché sur sa carte et par un coin de couleur dans sa case (gris acier : physique, bleu : magique).
- **Résistances des ennemis** : le tank résiste à la magie (l'Épée et les armes physiques en viennent à bout), le basique élite au physique, le rapide élite à la magie, le boss un peu aux deux, et le basique très légèrement aux deux. Les boucliers à côté des barres de PV du boss et des mini-boss montrent leurs résistances, et les nombres de dégâts deviennent **gris** quand un coup est bien réduit.
- **Pénétration** : nouveau passif (+5 par niveau) qui perce les résistances ; l'Estoc, la Fournaise et le Trait perçant en ont aussi.
- Quand toutes tes armes sont du même type, chaque level up te propose une nouvelle arme de l'autre type.
- Nouveaux effets visuels (pack PVFX Foundry) : pointes de terre, explosion de mine, ronces, foudre de l'Orage, éclairs étirés entre les ennemis, neige dans l'Aura de givre, flèches animées qui se fichent.

### Modifié

- **Fournaise** plus forte : une onde toutes les 1,5 s (au lieu de 1,8 s), et bien plus de dégâts sur les petits ennemis.
- Les **mini-boss et les boss** ne sont plus ralentis par rien, et les mini-boss reculent moitié moins.
- Mode sans fin : les ennemis résistent de plus en plus aux ralentissements (+10 % par minute, jusqu'à 80 %).
- Icône de la Hâte : un grimoire (l'éclair va à l'Éclair en chaîne).

## [0.2.2] — 2026-11-21

### Modifié

- Le tank n'est plus un orc vert : c'est maintenant un **démon rouge** à cornes, comme le reste du bestiaire (mêmes animations).

### Corrigé

- Barres de PV (joueur et boss) et barre d'XP : il restait un petit trou sombre à chaque bout et une ligne sombre en bas quand elles étaient pleines.
- Les cartes **Soin** et **Bourse** (quand tout est au maximum) n'avaient pas d'icône : potion rouge et bourse.

## [0.2.1] — 2026-11-21

### Modifié

- Nouvelle police pour le texte courant (descriptions des cartes, défis des persos, noms et effets de la Boutique, Profil, Options, aides en bas des écrans) : **monogram**, plus fine et plus lisible. Les titres, noms, boutons et chiffres gardent la police pixel du jeu.

## [0.2.0] — 2026-11-21

Une partie plus juste : nouvelles mutations, équilibrage complet des 10 minutes, cartes et annonces de boss dans le style du jeu.

### Ajouté

- Aura ardente : deux nouvelles mutations. **Aura de givre** (grand rayon, ralentit les ennemis de 45 %) et **Fournaise** (une onde de feu part du joueur toutes les 1,8 s, très forte contre les gros ennemis).
- Épée : nouvelle mutation **Estoc** (vise l'ennemi le plus proche, portée ×2, dégâts ×2), à la place de la Lame d'onde.
- Les ennemis lâchent parfois une pièce d'or (2 % pour les basiques et les rapides, 7,5 % pour les tanks).
- Grande barre de PV du boss en haut de l'écran, et petite barre sous le joueur quand il est blessé.
- Contour rouge quand il reste moins de 20 % des PV (il pulse plus vite sous 10 %).
- Quand tout le build est au maximum, chaque niveau propose **+15 PV** ou **+10 or**.

### Modifié

- Cartes de level up refaites : sorte de la carte, touche du clavier, crans de niveau, effet avant → après, ce que l'amélioration touche ; elles arrivent une par une.
- Survol de tous les boutons : curseur doré en pixels.
- Annonces des boss : la charge est marquée par des chevrons en pixels qui s'allument puis clignotent de plus en plus vite, avec une fissure au point d'arrivée ; l'invocation par un anneau violet qui se resserre.
- Barres de PV des mini-boss dans le cadre doré du jeu ; la part perdue reste claire un instant (on voit les gros coups). Le boss n'a plus de barre au-dessus de lui : la sienne est en haut de l'écran.
- Dégâts de toutes les armes +15 %.
- Épée : arc 200°, portée 125 px, plus de recul. Tourbillon : dégâts ×0,85 (au lieu de ×0,75), plus de recul.
- Boss de 9:00 : marche deux fois plus vite, charge annoncée en 0,5 s.
- Mode sans fin bien plus dur : chaque minute, les ennemis ont plus de PV, frappent plus fort, vont plus vite et reculent moins.
- XP nécessaire ×10 une fois le build complet. Moins de soins et d'or en fin de partie (or −50 %, plus de nourriture sur les mini-boss invoqués ni en sans fin). Les objets lâchés par un même ennemi ne se superposent plus.

### Corrigé

- La ligne d'annonce de la charge du boss de 9:00 était presque deux fois trop longue : elle montre maintenant la vraie trajectoire.

## [0.1.3] — 2026-11-21

Confort sur petit écran et en plein écran.

### Ajouté

- Écran de fin : l'icône de chaque arme devant son nom dans le damage meter (celle de la mutation si l'arme est mutée).

### Corrigé

- Petits écrans : le HUD, les menus et les écrans de fin rétrécissent maintenant avec le jeu au lieu de déborder.
- Écrans qui dépassaient même en 1280 × 720 : choix du perso (les 4 cartes sortaient sur les côtés), Options, Boutique et Profil (trop hauts). Lignes des Options et du Profil allégées, liseré à la couleur de l'arme dans le Profil.
- Plein écran : Échap le quitte toujours (le navigateur l'impose), mais la pause qui suit propose « Reprendre en plein écran (P) » ; un clic sur Reprendre ou la touche P le remet.

## [0.1.2] — 2026-11-20

Soins revus et retours de jeu sur la 0.1.1.

### Ajouté

- Écran de fin : vrais boutons « Continuer en sans fin » (après une victoire), « Rejouer » et « Menu principal ». Les touches C, R et M marchent toujours.
- Chaque mini-boss tué lâche de la nourriture (+20 PV).

### Modifié

- Caisses : 30 % de nourriture au lieu de 15 %.
- Vitalité : +15 PV max et +0,3 PV/s de régénération par niveau (au lieu de +20 PV max).
- Orbes géants : recul nettement réduit (×1,6 → ×1), les ennemis arrivent de nouveau au contact ; dégâts ×2 → ×1,8.

## [0.1.1] — 2026-11-20

Correctifs suite aux retours de deux testeurs sur la 0.1.0. Pas de nouveau contenu.

### Modifié

- Sol plus clair : les ennemis s'en détachent mieux.
- Cartes de level up plus grandes, texte agrandi, bonus chiffrés (« +10 % », « +20 PV ») en vert vif.
- Barre d'XP plus haute, cyan vif, avec un flash à chaque gain d'XP.
- Aura ardente (et ses mutations) : anneau plus fin, intérieur et étincelles plus discrets. La zone de dégâts ne change pas.
- Cartes de mutation : le nom et le contour de l'icône prennent la couleur de la mutation, pour distinguer les 2 variantes d'une arme.
- Pic de difficulté à 6:00 adouci : la vague de 6:00 passe de 9 à 7 ennemis/s et le rush de basiques de 7 à 4 par seconde.

## [0.1.0] — 2026-11-18

Première version numérotée. Le jeu tel qu'il était déjà publié sur itch.io, plus les nouveautés ci-dessous.

### Contenu de base

- Une partie de 10 minutes : déplacement au clavier (ZQSD / WASD / flèches), armes qui tirent seules, gemmes d'XP, level up avec 3 cartes au choix.
- 4 armes (Trait arcanique, Aura ardente, Orbes runiques, Épée), 5 niveaux et 2 mutations chacune ; 9 passifs ; 4 emplacements d'arme et 4 de passif.
- 3 types d'ennemis, 2 mini-boss (3:00 et 7:00), 2 boss (5:00 et 9:00) avec charge et invocation annoncées, rushs à 2:00 et 6:00.
- Victoire au timer si le boss de 9:00 est mort (sinon prolongations), puis mode sans fin.
- 4 persos à débloquer par des défis, mobilier cassable (or et nourriture), boutique de bonus permanents, profil et statistiques.
- Sprites, effets, interface, musiques et bruitages ; options (nombres de dégâts, compteur FPS, pause onglet caché, tremblement, volumes).

### Ajouté

- Version du jeu affichée dans le menu et sur l'écran de fin, écrite dans les sauvegardes.
- Régénération de base : 0,1 PV par seconde.
- Relance des cartes de level up : 2 par partie (touche R ou bouton). Les cartes affichées ne reviennent pas tant qu'il en reste d'autres.
- Options modifiables en partie : bouton « Options (O) » du menu pause.
- Plein écran : touche F ou case « Plein écran » des Options. Le quitter met la partie en pause.
- Gemme verte : un basique sur deux lâche une gemme qui vaut le double d'XP.

### Modifié

- « Jouer » reste grisé (« Chargement… ») tant que les sprites et effets ne sont pas chargés.
- Début de partie plus calme : moins d'ennemis pendant les 30 premières secondes.
- Dégâts arrondis à l'entier supérieur : un petit bonus en % compte toujours.
- Trait arcanique : 14 → 16 dégâts.
- Passifs proposés 2 fois moins souvent avant le niveau 10 (plus de cartes d'arme au début).
- Recul de toutes les armes ×1,2.
- Les ennemis distancés reviennent de tous les côtés (et plus seulement de face) : on ne peut plus tourner en rond avec la horde derrière soi.

### Corrigé

- La horde tassée se figeait en bouchon et suivait le joueur à ~40 % de sa vitesse.
