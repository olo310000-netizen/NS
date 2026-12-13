import {technicalSolutions} from './pau-technical-solutions.ts';
import {historySolutions} from './pau-history-solutions.ts';
import {maths2026} from './pau-maths-2026.ts';
import {functions2025} from './pau-functions-2025.ts';
import {functions2024} from './pau-functions-2024.ts';

type Solution = {source:string; result:string; review:string; referenceUrl?:string; steps:string[]};
type TopicEntry = {solution:Solution; topics?:string[]};

const math = (result:string, ...steps:string[]):TopicEntry => ({
  solution:{source:'IA', result, review:'Resolución propia del enunciado oficial · Ordinaria 2026. Los criterios no contienen una solución completa.', steps},
});
const philo = (result:string, ...steps:string[]):TopicEntry => ({
  solution:{source:'IA', result, review:'Respuesta modelo orientativa, escrita a partir del texto del examen y contrastada con la rúbrica oficial. No es la única respuesta válida.', steps},
});
const en = (result:string, ...steps:string[]):TopicEntry => ({
  solution:{source:'IA', result:result||steps.map(step=>step.split(' · ')[0]).join('\n'), review:'Claves contrastadas con el solucionario oficial de acceso; explicaciones elaboradas por IA. Consulta el PDF para ver las variantes admitidas.', steps},
});

const pluralism = philo(
  'Tesis: el pluralismo ayuda a corregir errores y a construir una justicia imparcial, pero no convierte todas las opiniones en igualmente válidas.',
  'En una sociedad plural convivimos con personas que interpretan de manera diferente los mismos hechos y discrepan sobre lo justo. ¿Es esa diversidad una amenaza? Sostengo que es una condición para buscar la verdad y mejorar nuestras instituciones, aunque no basta por sí sola: necesitamos pruebas, razones públicas y una disposición real a rectificar.',
  'En primer lugar, la discrepancia hace visibles supuestos que un grupo homogéneo puede pasar por alto. John Stuart Mill defendía que silenciar una opinión puede privarnos de la verdad o de la ocasión de entender mejor por qué una creencia acertada lo es. Así, que dos investigadores interpreten de forma distinta unos resultados permite preguntar si la muestra era representativa. Ahora bien, las dos explicaciones no tienen el mismo valor por el mero hecho de existir: la que resiste la crítica y concuerda con las pruebas queda mejor justificada.',
  'En cuanto a la justicia, un acuerdo entre quienes ya se benefician de una norma no garantiza su imparcialidad. Si una ciudad decide cómo repartir su presupuesto sin escuchar a las personas con movilidad reducida, puede ignorar barreras que sus dirigentes no sufren. El pluralismo amplía la información relevante, pero incluir a todos tampoco significa aceptar cualquier demanda. Una norma que niegue derechos básicos a un grupo no se vuelve justa porque alguien la defienda.',
  'Cabe objetar que el desacuerdo permanente puede paralizar decisiones urgentes. Es cierto; pero una comunidad puede fijar plazos, decidir provisionalmente y revisar su decisión a la luz de sus consecuencias. El problema no es discrepar, sino hacerlo sin procedimientos que permitan contrastar razones y actuar.',
  'En conclusión, la verdad no se decide por votación y la justicia no equivale a sumar preferencias. Sin embargo, una sociedad que excluye de antemano las objeciones se arriesga a confundir sus costumbres con la verdad y sus privilegios con la justicia.',
);

export const currentSolutions: Record<string,TopicEntry> = {
  ...analysisAnswers,
  ...maths2026,
  ...functions2025,
  ...functions2024,
  ...Object.fromEntries([
    ['matematicas-2023-04fefbb14d-p1-4','Tangencia en (2,5). Área: 8/3 unidades cuadradas.','La pendiente es f′(x)=2x=4, de modo que x=2, f(2)=5.','Entre x=0 y x=2 la parábola está encima de la recta: la separación es (x−2)². La integral de esa diferencia es [(x−2)³/3] de 0 a 2, igual a 8/3.'],
    ['matematicas-2023-78a8cac9da-p1-2','a=5, b=4. Normal: y=(16/5)x−5/4.','Al dividir obtenemos x+b+(a+b²)/(x−b); la asíntota fija b=4. El punto exige (1+a)/(1−4)=−2, por lo que a=5.','En x=0, f(0)=−5/4. La derivada es 1−21/(x−4)², con pendiente −5/16 en cero. La normal tiene pendiente 16/5.'],
    ['matematicas-2023-78a8cac9da-p1-3','f crece estrictamente en todo ℝ. Área: e−1.','F(x)=exp(x²), luego f(x)=2x exp(x²). Su derivada (2+4x²)exp(x²) es positiva para todo x.','f se anula en cero y es positiva hasta x=1: el área es F(1)−F(0)=e−1.'],
    ['matematicas-2023-a53914a49c-p1-2','Curvatura hacia abajo para x<0 y hacia arriba para x>0. Sin inflexiones. Asíntotas x=0 e y=0.','Para x<0, f=−1/x² y f″=−6/x⁴. Para x>0, f=1/x² y f″=6/x⁴. El cero no pertenece al dominio.','La rama izquierda desciende de 0⁻ a −∞; la derecha desciende de +∞ a 0⁺. Son simétricas respecto al origen.']
  ].map(([id,result,...steps])=>[id,{solution:{source:'IA',result,steps,review:'Desarrollo propio del examen andaluz de 2023.'}}])),
  ...technicalSolutions,
  ...historySolutions,
  'matematicas-2026-85aa07880b-p1-1': {
    ...math('Radio y altura rectangular: 8/(4 + π) m ≈ 1,12 m. Ancho y altura total: 16/(4 + π) m ≈ 2,24 m.',
      'Sea r el radio del semicírculo y h la altura del rectángulo. El ancho es 2r. El borde exterior mide 2h + (2 + π)r = 8; el diámetro de unión no se cuenta.',
      'El área es A = 2rh + πr²/2 = 8r − (2 + π/2)r², con 0 < r < 8/(2 + π).',
      'A′(r) = 8 − (4 + π)r. Se anula en r = 8/(4 + π), dentro del dominio. Como A″(r) = −(4 + π) < 0, es el máximo.',
      'Sustituyendo en el perímetro sale h = r. La altura total es h + r = 2r, igual al ancho.'),
    topics:['Optimización','Derivadas y aplicaciones'],
  },
  'matematicas-2026-85aa07880b-p1-2': math('a) m = 0 o m = 3. b) Área = 2√2; volumen = 2/3.',
    'AB = (1,m−2,1), AC = (2,2,2) y AD = (0,−3,m). El producto AB × AC es (2m−6,0,6−2m).',
    'Los puntos son coplanarios si el producto mixto (AB × AC) · AD = m(6−2m) es cero. Esto sucede para m = 0 o m = 3.',
    'Con m = 1, el producto vectorial vale (−4,0,4), de módulo 4√2. El área es la mitad de ese módulo; el volumen es |4|/6.'),
  'matematicas-2026-85aa07880b-p2-3-3-1': {
    ...math('a) Compatible determinado si a no es −1 ni 5; incompatible si a = −1; compatible indeterminado si a = 5. b) (x,y,z) = (−2/3,−2,1).',
      'Al expandir por la primera columna, det = 3[(1−a)(3−a)−8] = 3(a−5)(a+1). Si no es cero, hay solución única.',
      'Con a = −1 las dos últimas ecuaciones exigen y + z = 0 y 4(y + z) = −6, que se contradicen.',
      'Con a = 5, las dos últimas ecuaciones se reducen a z = 2y. Tomando y = t, la primera da x = (25+t)/3. Hay infinitas soluciones.',
      'Con a = 0, y + 2z = 0 y 4y + 3z = −5 dan z = 1 e y = −2. La primera ecuación, 3x − y = 0, da x = −2/3.'),
    topics:['Matrices y sistemas'],
  },
  'matematicas-2026-85aa07880b-p2-3-3-2': math('a) 8. b) 4.',
    'Si R₁, R₂ y R₃ son las filas de A, las del determinante pedido son −R₃, R₁−R₂ y 4R₂.',
    'Saca los factores −1 y 4. El término con R₂ en la segunda y tercera fila se anula. La permutación (R₃,R₁,R₂) es par, de modo que queda −4|A| = 8.',
    'Por multiplicatividad, |A⁻¹(Aᵗ)²A| = |A|⁻¹|Aᵗ|²|A| = (−2)² = 4.'),
  'matematicas-2026-85aa07880b-p2-4-4-1': math('F(x) = 12 ln(1 + eˣ) − 4eˣ + 4.',
    'Con t = eˣ se cumple dt = eˣ dx. El integrando se transforma en (8−4t)/(1+t) = −4 + 12/(1+t).',
    'Por tanto F(x) = −4eˣ + 12 ln(1+eˣ) + C. Como la tangente pasa por (0,12 ln 2), F(0) = 12 ln 2 y C = 4.',
    'La pendiente también coincide: F′(0) = f(0) = (8−4)/2 = 2.'),
  'matematicas-2026-85aa07880b-p2-4-4-2': math('a) 3/5. b) 9/16.',
    'Si se transfiere plata (P₁), quedan 6 monedas de oro de 10 en la segunda bolsa. P(O₂ | P₁) = 6/10 = 3/5.',
    'Si se transfiere oro (O₁), P(O₂ | O₁) = 7/10. La probabilidad total de sacar oro de la segunda es (3/5)(6/10) + (2/5)(7/10) = 32/50.',
    'Por Bayes, P(P₁ | O₂) = [(3/5)(6/10)] / (32/50) = 18/32 = 9/16.'),
  'filosofia-2026-7541764925-p1-326936': pluralism,
  'filosofia-2026-7541764925-p2-326936': pluralism,
  'filosofia-2026-7541764925-p1-b8b7fa': philo(
    'Nietzsche, La gaya ciencia, § 125. El pasaje anuncia la pérdida del fundamento trascendente de los valores y pregunta cómo orientarse tras ese derrumbe.',
    '1. Problema e ideas del texto. La escena no narra una muerte literal: escenifica el hundimiento de la fe que servía de centro a la cultura europea. Las imágenes de la Tierra sin Sol y de un mundo sin arriba ni abajo traducen esa pérdida al problema de la orientación: con el antiguo fundamento en crisis, los criterios para distinguir lo verdadero y lo valioso ya no parecen evidentes. El plural «nosotros» atribuye el cambio a una transformación cultural colectiva, no a una acción del personaje.',
    '2. Relación con Nietzsche. Su crítica a la metafísica y a la moral cuestiona la pretensión de que un mundo superior garantice de una vez por todas la verdad y el bien. Cuando esa garantía deja de convencer, surge el nihilismo: los valores supremos pierden autoridad y puede parecer que nada merece afirmarse. El pasaje diagnostica esa crisis, pero no obliga a quedarse en ella. La genealogía muestra que los valores tienen historia y la transvaloración plantea la tarea de crear y examinar valores que afirmen la vida.',
    '3. Contraste con el racionalismo moderno de Descartes. Ambos ponen en cuestión certezas recibidas, pero la duda cartesiana es un método para alcanzar un fundamento seguro. Parte del cogito y recurre a un Dios no engañador para asegurar la verdad de lo percibido clara y distintamente. En Nietzsche, el desmoronamiento de un fundamento divino es precisamente el problema: en vez de restaurar esa garantía, interroga de dónde proceden nuestras certezas y qué formas de vida sostienen.',
  ),
  'filosofia-2026-7541764925-p2-8f4313': philo(
    'Locke, Segundo Tratado del Gobierno Civil, § 6. La libertad natural no es licencia: la razón obliga a respetar la vida, la libertad y los bienes ajenos.',
    '1. Problema e ideas del texto. Locke se pregunta qué límites tiene la libertad cuando aún no existe una autoridad civil común. Su tesis es que podemos disponer de nosotros y de nuestras posesiones sin pedir permiso a otro, pero eso no autoriza a destruir ni a dañar arbitrariamente. La razón muestra que, siendo todos iguales e independientes, nadie posee un derecho natural a someter a los demás. Por ello la libertad de uno es compatible con la ajena bajo una ley común.',
    '2. Relación con Locke. Los derechos naturales son anteriores al gobierno. El problema del estado de naturaleza no es la ausencia total de normas, sino que cada persona puede interpretar y ejecutar la ley por su cuenta, sin juez imparcial. Por consentimiento se forma una sociedad política para proteger mejor vida, libertad y propiedad. Como el poder es un encargo limitado, el gobierno que vulnera esos fines pierde legitimidad.',
    '3. Contraste con Aristóteles en la filosofía antigua. Los dos niegan que vivir bien con otros consista en hacer lo que apetezca: las acciones quedan sujetas a exigencias de justicia. Sin embargo, para Aristóteles la polis surge por naturaleza y tiene como fin la vida buena, no es un pacto entre individuos originalmente independientes. Para Locke la autoridad política necesita consentimiento y protege derechos que ya existían antes de constituirla. La diferencia está en el origen y el fin del poder, no solo en que ambos defiendan límites.',
  ),
  'ingles-2026-90857592f69f73-comprension-lectora': en(
    'A1 d · A2 b · A3 False · A4 True · A5 False · A6 True · A7.1 displayed · A7.2 tight · A8.1 closet · A8.2 wrapped.',
    'A1 y A2: las opciones correctas son d y b. Lee cada opción completa antes de marcarla.',
    'A3 (líneas 2–3): busca la oración que cuenta cómo huyeron. A4 (12–13): la que explica cómo desmantelar las joyas afecta a su precio.',
    'A5 (16–17): busca la declaración que niega que esperasen un robo. A6 (22–24): identifica la oración que vincula el robo con la vergüenza del Gobierno francés.',
    'Estas pistas no sustituyen la justificación: para A3–A6 copia las palabras exactas que aportan la prueba. La redacción aceptada está en la corrección oficial enlazada.',
    'A7 y A8: displayed (l. 7), tight (l. 15), closet (l. 18) y wrapped (l. 19).',
  ),
  'ingles-2026-90857592f69f73-gramatica': en(
    '',
    'B1. That’s the most interesting documentary I have seen. · Superlativo con present perfect.',
    'B2. Whereas my parents enjoy watching movies in the sitting room, I like to stream them in bed. · Contraste entre dos cláusulas.',
    'B3. My neighbour isn’t fond of parties. · Be fond of.',
    'B4. Security knows how many people there are inside the building at every time. · Pregunta indirecta, sin inversión.',
    'B5. Tim founded an advertising firm which has recently gone bankrupt. · Which introduce la relativa.',
    'B6. “Would you like to dance with me?” Clara asked Nigel. · Invitación en estilo directo.',
    'B7. Some influencers are known to buy their Instagram followers. · Pasiva de verbo declarativo seguida de infinitivo.',
    'B8. I wish I could afford to travel abroad next summer. · Wish + could.',
    'B9. All you need for a good hike is Google Maps and some snacks. · All + oración de relativo sin that.',
    'B10. The couple are having their baby looked after while they are out for the evening. · Have + objeto + participio.',
    'B11. Joe must have stayed up gaming all night, because he looks very tired. · Must have + participio para deducir algo del pasado.',
    'B12. As long as you do yoga, you can reduce stress significantly. · As long as introduce la condición.',
  ),
  'ingles-2026-90857592f69f73-writing': {
    solution:{
      source:'IA',
      result:'Dos redacciones modelo (C1: música en tu vida; C2: tus series favoritas). En el examen se elige solo un tema y se escriben 140–180 palabras.',
      review:'Modelos originales de IA ajustados a la rúbrica oficial de contenido y expresión; no son respuestas oficiales.',
      steps:[
        'C1 · Music in my life. Music is the one thing I never get tired of. I listen to it on the way to school, but its biggest role in my life is giving me a way to express ideas that I would struggle to put into words.\n\nFor example, when I get home after a difficult day, I sometimes open a music program and start with a simple drum pattern. Then I add a melody and try different sounds until the track feels right. The result is not always good, but the process helps me concentrate on something I can change instead of worrying about what has already happened.\n\nMusic also brings me closer to other people. Sharing an unfinished track with a friend can be uncomfortable, yet their suggestions often make it better. In the end, music is both a private way to make sense of my day and a reason to start conversations I might not otherwise have.',
        'C2 · My favourite kind of series. I enjoy detective series most, especially when the story focuses on solving a mystery rather than on action. A good detective series makes me feel like a participant: I can pause an episode, rethink a clue and change my theory before the characters do.\n\nWhat I like best is a fair surprise. If the final episode reveals something that was hinted at much earlier, I want to go back and see what I missed. On the other hand, if the solution depends on a character we have never met, the ending feels unfair. I also prefer detectives who make mistakes, because their wrong guesses make my own seem less ridiculous.\n\nI do not watch these shows just to find out who committed the crime. I watch them for the pleasure of putting an explanation together. That is why I would choose a slow mystery with convincing characters over a series full of spectacular chases.',
        'Qué comprobar al corregirte: responde al tema desde el primer párrafo, da razones o ejemplos concretos, cierra sin abrir otro tema y revisa concordancia, tiempos verbales y conectores. Cuenta las palabras y anota el total en el examen.',
      ],
    },
  },
};
import {analysisAnswers} from './analysis-answers.ts';
