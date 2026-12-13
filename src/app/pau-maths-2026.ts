const der='Derivadas y aplicaciones', opt='Optimización', lim='Límites y continuidad', int='Integrales y áreas', alg='Matrices y sistemas', geo='Geometría espacial', prob='Probabilidad y estadística';
const suffix=['p1-1','p1-2','p2-3-3-1','p2-3-3-2','p2-4-4-1','p2-4-4-2'];
type Row = [string[],string,...string[]];
const sets:Record<string,Row[]> = {
 cb77dd179f:[
  [[opt,der],'160 m junto al camino y 720 m en perpendicular; área 115 200 m².','Si x va junto al camino e y es perpendicular, el coste es 90x+20y=28 800. Para un área máxima se agota el presupuesto.','A(x)=x(1440−4,5x), 0≤x≤320. A′(x)=1440−9x se anula en 160 y A″=−9<0. Entonces y=720.'],
  [[der,int],'a=2, b=2.','En π/2, f′=−b sen(bπ/2)=0. Como 0<b<3, el único cero posible corresponde a b=2.','La integral de cos(2x) entre 0 y π se anula; la de a sen x vale 2a. Igualando a 4 resulta a=2.'],
  [[geo],'a) m=±2. b) (0,±√20,0).','u×v=(−m,−3,2m). Al igualar su módulo a √29 sale 5m²+9=29.','Para m=0 el producto vectorial es (0,−3,0). Los vectores perpendiculares a ambos son sus múltiplos; impón módulo √20.'],
  [[geo],'a) Paralela no contenida si m=1/2; secante en otro caso. b) x−6y−4z+7=0.','nπ·vᵣ=(2,−1,2)·(2,1,m−2)=2m−1. El punto (1,0,2) no pertenece a π, pues al sustituir se obtiene 3.','Con m=1, el normal buscado es perpendicular tanto a (2,1,−1) como a nπ. Su producto vectorial es (1,−6,−4). Usa el punto (1,0,2).'],
  [[alg],'a) Compatible indeterminado: (x,y,z)=(3,t,−2−t). b) Sí, todas las soluciones.','Suma la primera y tercera ecuación para obtener x=3. Ambas dejan y+z=−2. La segunda exige 21+3(y+z)=15, lo que se cumple.'],
  [[prob],'a) ≈0,589. b) ≈183,5 cm.','Tipifica: P(168<X<180)=Φ(8/7)−Φ(−4/7). Con la tabla redondeando a centésimas resulta 0,8729−0,2843=0,5886.','El umbral deja un 95 % por debajo: z≈1,645. Así x=172+7z≈183,5 cm.'],
 ],
 '24f6f1f0f6':[
  [[opt,der],'Ambos catetos miden 10√2 m; área máxima 100 m².','Si el primer cateto mide x, el otro es √(400−x²). Maximiza A²=x²(400−x²)/4, ya que A≥0.','Con u=x² la expresión es una parábola cóncava de vértice u=200. Los extremos degenerados dan área cero.'],
  [[alg],'Compatible determinado si m∉{1,2}; indeterminado si m=1; incompatible si m=2.','Pasa a (A−mI)X=B; el determinante es −(m−2)(m−1)².','Para m=1, la primera ecuación coincide con la segunda: 2y+z=3. La tercera es −2x−z=1. Para m=2, y+z=3 y −2x−2z=1 implican que −x+2y+z=13/2, en contradicción con el 3 exigido por la primera.'],
  [[lim],'0.','Al aplicar L’Hôpital para x→0 se obtiene 2x[1−cos(x²)]/sen x. Como x/sen x→1 y 1−cos(x²)→0, el producto tiende a 0.'],
  [[int],'a) −2π. b) f es par y la integral en [−π,π] vale −4π.','Integra dos veces por partes: una primitiva es x² sen x+2x cos x−2 sen x. Evalúa en 0 y π.','El producto de x² y cos x es par; por tanto la integral simétrica duplica la de [0,π].'],
  [[geo],'a) 1/√2. b) 30°.','AB×AC es proporcional a (−1,0,1), así que el plano ABC es −x+z−1=0. La distancia desde D es |−1+1−1|/√2.','AD=(0,1,−1). El seno del ángulo recta–plano es |n·AD|/(‖n‖‖AD‖)=1/2.'],
  [[prob],'a) 3/4. b) 2/7.','Por simetría la segunda posición es Virex con probabilidad 6/8.','La probabilidad conjunta de Borez primero y Virex segundo es (2/8)(6/7). Divide entre P(Virex segundo)=6/8.'],
 ],
 e737b22fbe:[
  [[int],'≈1528 peces.','P(10)=1000+∫₀¹⁰20t e^(−t/10) dt. Por partes una primitiva es −200(t+10)e^(−t/10).','Al evaluar resulta 3000−4000/e≈1528,48 peces.'],
  [[der],'a=3, b=0, c=−4.','f′(x)=3x²+2ax+b. De f′(0)=0 resulta b=0. La tangente paralela a y=−3x exige f′(−1)=−3, luego 3−2a=−3.','Sustituye a=3 y b=0 en f(1)=0 para obtener c=−4.'],
  [[alg],'Verdura: 28 €; carne: 46 €; pescado: 60 €.','Si x,y,z son los gastos anteriores, x+y+z=115, z=2x y 1,12x+1,15y+1,20z=134.','Sustituye y=115−3x y z=2x para hallar x=25, y=40, z=50. Aplica cada aumento.'],
  [[alg],'a) det X=25/4. b) Y tiene filas (4,0) y (−5/2,1/2).','det A=2, det B=4. Tomando determinantes en A³XBᵗ=5B²A⁻¹, 2³·4·det X=5²·4²/2.','Multiplica A³YB⁻¹=A² a la izquierda por A⁻³ y a la derecha por B. Sale Y=A⁻¹B.'],
  [[geo],'a) (−1,0,4)+t(3,2,1). b) (2,−1,2).','Sustituye r en π: 2−4λ=0, de donde sale el punto (−1,0,4). Un director perpendicular al de r y al normal de π es (3,2,1).','Para reflejar P, resta 2(x−2y+z−3)/(1²+(-2)²+1²) veces (1,−2,1). En P el numerador sin el 2 es −3.'],
  [[prob],'a) 3,8 %. b) Máquina A (≈35,53 %).','Las probabilidades conjuntas de máquina y defecto son 0,0135, 0,0120 y 0,0125. Sumándolas sale 0,038.','Los tres cocientes de Bayes tienen el mismo denominador. El mayor numerador es el de A.'],
 ],
 '55bfd829e2':[
  [[opt,der,int],'a) t=1 año (2 W). b) 2 ln 10 en las unidades de la integral (W·año).','P′(t)=4(1−t²)/(1+t²)². Es positiva antes de 1 y negativa después; P(1)=2.','Sustituye u=1+x²: ∫₀³4x/(1+x²) dx=2[ln(1+x²)]₀³. Como x mide años, la integral de potencia respecto al tiempo tiene unidades W·año.'],
  [[alg],'a) 380 €. b) A=20 €, B=20 €, C=40 €.','Si a,b,c son los precios sin descuento, 9a+8b+8c=660 y 3a+4b=140. Resta dos veces la segunda a la primera: 3a+8c=380.','Con c=2a, la última igualdad da 19a=380. Obtén después b de la segunda ecuación.'],
  [[geo],'a) 21/2. b) 4x+5y−20z+44=0 y 4x+5y−20z−40=0.','Los cortes con los ejes son (−5,0,0), (0,−4,0) y (0,0,1). El producto vectorial de dos lados desde el primero es (−4,−5,20), de módulo 21.','El plano paralelo con término independiente d queda a distancia |d−2|/21 de P. Al igualar a 2 sale d=44 o d=−40.'],
  [[geo],'a) (1,1,0)+t(1,1,1). b) x+y+z=2.','Los normales de ambos planos son (2,−1,−1) y (1,−2,1); su producto vectorial es (−3,−3,−3).','El vector (1,1,1) sirve tanto de dirección de la recta como de normal del plano pedido. P pertenece a ambos.'],
  [[lim],'a=±2√2.','Numerador y denominador se anulan en 0, y sus primeras derivadas también. Aplica L’Hôpital dos veces: la segunda derivada de e^(−ax) en 0 es a² y la de (1−ax)cos(2x) es −4.','El cociente tiende a (a²+4)/2. Igualar a 6 da a²=8.'],
  [[prob],'a) ≈1,31 %. b) Se esperan unas 68 niñas.','P(X>54)=1−Φ(4/1,8)≈0,0131 con z=2,22.','Los extremos del segundo intervalo están a una desviación típica de la media: P(−1≤Z≤1)≈0,6827. Multiplica por 100.'],
 ],
 '60c7684e72':[
  [[lim,der],'7<f(t)≤8. Alcanza 8 m³ en t=4 s, nunca 7 m³ en un instante finito, y tiende a 7 m³.','El exponente −(t−4)² es no positivo y vale cero solo en 4. Su exponencial pertenece a (0,1].','Al tender t a infinito el exponente tiende a −∞, de modo que la exponencial tiende a 0.'],
  [[geo],'a) x+2y−z=3. b) 30°.','El plano mediador pasa por el punto medio (5,0,2) y tiene como normal PQ=(2,4,−2), proporcional a (1,2,−1).','El seno del ángulo recta–plano es |(2,4,−2)·(2,1,1)|/(√24√6)=6/12.'],
  [[lim,der],'a=−10, b=8.','Cerca de x=1/2, 2|x²−1|=2−2x². Su valor y su derivada por la izquierda son 3/2 y −2.','Impón continuidad: a/4+b/2=3/2. Iguala las derivadas: a+b=−2. El sistema da a=−10 y b=8.'],
  [[int],'a) 2−ln 3. b) f es impar y la integral de −2 a 2 vale 0.','Para x≥0, x/(1+x)=1−1/(1+x). La primitiva x−ln(1+x) da el valor pedido.','El numerador es impar y el denominador es par y positivo. Las áreas con signo se cancelan en el intervalo simétrico.'],
  [[alg],'X=(−7,1,−11).','Agrupa X(I−A)=2C+Bᵗ=(1,10,7). Si X=(x,y,z), el producto es (y,−y−z,−x).','Iguala componente a componente: y=1, z=−11, x=−7.'],
  [[prob],'a) 11/24. b) 4/17.','Para A o francés aplica inclusión-exclusión: (40+35−10)/120=55/120.','Entre los 85 estudiantes de inglés, 20 son de la clase C, por lo que P(C|inglés)=20/85.'],
 ],
};
export const maths2026=Object.fromEntries(Object.entries(sets).flatMap(([exam,rows])=>rows.map(([topics,result,...steps],i)=>[
  `matematicas-2026-${exam}-${suffix[i]}`,
  {topics,solution:{source:'IA',result,steps,review:'Resolución propia del enunciado oficial de la PAU de Andalucía de 2026. El documento de criterios se enlaza aparte.'}},
])));
