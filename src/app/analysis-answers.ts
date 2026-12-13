export const analysisAnswers= {
 "matematicas-2025-6910ae80bb-p1-2": {
  "topics": [
   "Áreas entre curvas"
  ],
  "solution": {
   "source": "IA",
   "result": "a = 1. El recinto queda entre la parábola de vértice (1,0) y la horizontal y = a.",
   "steps": [
    "Las intersecciones son (1−√a,a) y (1+√a,a). En ese intervalo la recta está por encima. Para el esbozo sombrea el interior entre las dos curvas.",
    "Por simetría, el área es 2∫₀^√a (a−u²)du = 4a√a/3, donde u=x−1. Al igualar a 4/3 resulta a=1."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-6910ae80bb-p1-3": {
  "topics": [
   "Integrales"
  ],
  "solution": {
   "source": "IA",
   "result": "La integral vale −3/4.",
   "steps": [
    "Separa en cero. Una primitiva de x·sen(2x), por partes, es −x·cos(2x)/2 + sen(2x)/4. Entre −π/4 y 0 aporta 1/4.",
    "En [0,1], usa sen(πx)/π − x. La segunda parte aporta −1 y la suma es −3/4."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-6910ae80bb-p2-4": {
  "topics": [
   "Geometría del espacio"
  ],
  "solution": {
   "source": "IA",
   "result": "Área 15. Los puntos son (0,0,5) y (0,0,−65/11).",
   "steps": [
    "AB × AC = (−4,20,22) tiene módulo 30. El triángulo ocupa la mitad del paralelogramo.",
    "Para D=(0,0,z), el producto mixto con AD vale 22z+10. Exige abs(22z+10)/6=20 y resuelve ambas posibilidades."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-6910ae80bb-p2-5": {
  "topics": [
   "Geometría del espacio"
  ],
  "solution": {
   "source": "IA",
   "result": "P′=(−3,−2,−3). Los planos son 2x+y+2z−1=0 y 2x+y+2z+11=0.",
   "steps": [
    "La normal n=(2,1,2) cumple n·n=9. Al sustituir P en el primer miembro sale 9. Su pie es H=P−(9/9)n y el simétrico P′=2H−P.",
    "Con la misma normal, la distancia entre planos es abs(d−5)/3. Igualando a 2 salen d=−1 y d=11."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-6910ae80bb-p2-6": {
  "topics": [
   "Matrices y determinantes"
  ],
  "solution": {
   "source": "IA",
   "result": "Existe inversa si α es distinto de −2, 0 y 4. Para α=1, A⁻¹=(1/9)·[[4,5,−5],[1,−1,1],[−5,5,4]].",
   "steps": [
    "Desarrolla por la primera fila: det A=α(α²−α−4)−α(α+4)=α(α−4)(α+2).",
    "Para α=1, el determinante es −9. La transpuesta de los cofactores tiene filas (−4,−5,5), (−1,1,−1), (5,−5,−4). Divide por −9."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-6910ae80bb-p2-7": {
  "topics": [
   "Probabilidad"
  ],
  "solution": {
   "source": "IA",
   "result": "a) 0,7745 aproximadamente. b) 0,3944 aproximadamente.",
   "steps": [
    "Para la máquina en condiciones ideales tipifica con Z=(X−13)/0,1. Los límites son −1 y 1,5: Φ(1,5)−Φ(−1)≈0,7745.",
    "El 15 de julio cambia tanto la media como la desviación. Los límites son 0 y 1,25: Φ(1,25)−Φ(0)≈0,3944."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-e3577e777a-p1-1": {
  "topics": [
   "Geometría del espacio"
  ],
  "solution": {
   "source": "IA",
   "result": "k=26. Para k=0, el plano es −5x−3y+z+6=0.",
   "steps": [
    "Escribe r=(t,2−t,k+2t) y s=(−2−u,−3+2u,1+u). Al igualar x e y salen u=7, t=−9. De la tercera coordenada, k−18=8.",
    "Una normal al plano es (1,−1,2)×(−1,2,1)=(−5,−3,1). El punto (0,2,0) pertenece a r para k=0 y fija el término independiente."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-e3577e777a-p1-2": {
  "topics": [
   "Optimización"
  ],
  "solution": {
   "source": "IA",
   "result": "Debe nadar hacia (3/2,√(5/2)). La distancia mínima es √11/2.",
   "steps": [
    "Para el punto (x,√(x+1)), con x≥−1, el cuadrado de la distancia a (2,0) es (x−2)²+x+1.",
    "Completa el cuadrado: D²=(x−3/2)²+11/4. El mínimo se alcanza en x=3/2, que pertenece al dominio. Para la distancia toma la raíz."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-e3577e777a-p2-4": {
  "topics": [
   "Matrices y determinantes"
  ],
  "solution": {
   "source": "IA",
   "result": "a) 60. b) −20.",
   "steps": [
    "En a) parte de la transpuesta de M, con determinante −5. Intercambia columnas 2 y 3, multiplica la tercera por 2 y las filas segunda y tercera por 3 y 2. Da (−5)(−1)·2·3·2=60.",
    "En b) duplica la primera fila y réstale tres veces la tercera. La sustracción conserva el determinante obtenido. Después duplica la tercera columna: (−5)·2·2=−20."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-e3577e777a-p2-5": {
  "topics": [
   "Matrices y determinantes"
  ],
  "solution": {
   "source": "IA",
   "result": "a=−1, b=1. X=(1/4)·[[1,−1,1],[1,2,1]].",
   "steps": [
    "La esquina superior derecha de A² vale 3(a+1), que debe ser 0. La inferior derecha vale 3b+1 y debe ser 4. Con estos valores también se cumplen las otras dos entradas.",
    "Así A²=4I y la ecuación queda 4X=Bᵗ. Divide cada entrada de la transpuesta por 4."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-e3577e777a-p2-6": {
  "topics": [
   "Áreas entre curvas"
  ],
  "solution": {
   "source": "IA",
   "result": "Área total 2(e+1/e−2).",
   "steps": [
    "Ambas gráficas están bajo el eje horizontal y son reflejos una de otra respecto del eje vertical. Se cortan en (0,−1). La función −exp(x) decrece y −exp(−x) crece.",
    "En [0,1] la superior es −exp(−x). Por simetría duplica la integral de exp(x)−exp(−x) entre 0 y 1. Su primitiva es exp(x)+exp(−x)."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-e3577e777a-p2-7": {
  "topics": [
   "Probabilidad"
  ],
  "solution": {
   "source": "IA",
   "result": "a) σ ≈ 68,2 g. b) Aproximadamente el 44,36 %.",
   "steps": [
    "P(X≤230)=0,67. Busca el cuantil Φ⁻¹(0,67)≈0,440 y despeja σ de 30/σ=0,440.",
    "Con σ=50, los extremos 160 y 220 se tipifican en −0,8 y 0,4. La diferencia de probabilidades acumuladas es 0,6554−0,2119≈0,4436 con valores sin redondear."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-ffde0a97ab-p1-2": {
  "topics": [
   "Integrales"
  ],
  "solution": {
   "source": "IA",
   "result": "π/2.",
   "steps": [
    "Escribe el denominador como (x²−3)²+1. Sustituye t=x²−3 y 4x dx=2dt. Los límites √3 y 2 pasan a ser 0 y 1.",
    "Integra 2/(1+t²): se obtiene 2(arctan 1−arctan 0)=π/2."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-ffde0a97ab-p1-3": {
  "topics": [
   "Áreas entre curvas"
  ],
  "solution": {
   "source": "IA",
   "result": "Los cortes son (−1,0) y (1,0). El área es 4/3.",
   "steps": [
    "f−g=x³+x²−x−1=(x−1)(x+1)². Hay tangencia en x=−1 y cruce en x=1. En el recinto la parábola va arriba y pasa por (0,1), mientras la cúbica pasa por (0,0).",
    "Integra g−f=1+x−x²−x³ entre −1 y 1. Los términos impares se cancelan y quedan 2−2/3."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-ffde0a97ab-p2-4": {
  "topics": [
   "Matrices y determinantes"
  ],
  "solution": {
   "source": "IA",
   "result": "A⁻¹=[[1,0,−1],[−1,−4,−4],[1,3,3]]. A²⁰²⁵=−I.",
   "steps": [
    "Al multiplicar se obtiene A² con filas (−1,0,1), (1,4,4), (−1,−3,−3). Multiplicar otra vez por A da −I, de modo que A·(−A²)=I.",
    "Como 2025=3·675, se tiene (A³)⁶⁷⁵=(−I)⁶⁷⁵=−I."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-ffde0a97ab-p2-5": {
  "topics": [
   "Matrices y determinantes"
  ],
  "solution": {
   "source": "IA",
   "result": "a) −1. b) −1.",
   "steps": [
    "Llama R,S,T a las tres filas originales. Las nuevas filas son R+S, R y 2R+T. Resta la segunda a la primera y dos veces la segunda a la tercera. Quedan S,R,T: un intercambio.",
    "Para b), transpón la matriz original, permuta sus filas en orden 3,1,2 y después intercambia las dos primeras columnas. La permutación cíclica tiene signo positivo y el intercambio, negativo."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-ffde0a97ab-p2-6": {
  "topics": [
   "Geometría del espacio"
  ],
  "solution": {
   "source": "IA",
   "result": "A′=(−5/3,−2/3,−8/3). Plano pedido: x+2y−3z=5.",
   "steps": [
    "Para reflejar A, réstale dos veces su desplazamiento normal: A′=A−2(1+2+0+1)(1,1,1)/3.",
    "El segundo plano tiene como direcciones AB=(2,−1,0) y la normal (1,1,1) al primero. Una normal es (1,2,−3). Al sustituir A se obtiene 5."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-ffde0a97ab-p2-7": {
  "topics": [
   "Probabilidad"
  ],
  "solution": {
   "source": "IA",
   "result": "a) 11 %. b) 27,5 %.",
   "steps": [
    "Del total de tazas, el 29 % son expresos y el 18 % son expresos con cafeína. La diferencia da P(expreso y descafeinado)=0,11.",
    "La proporción global con cafeína es 0,18+0,31+0,11=0,60. Para condicionar a descafeinado divide 0,11 entre 0,40."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-d4d89a4954-p1-1": {
  "topics": [
   "Integrales"
  ],
  "solution": {
   "source": "IA",
   "result": "F(x)=x²/2−ln(1+x²)/2+arctan x+5.",
   "steps": [
    "Divide los polinomios: (x³+1)/(x²+1)=x+(1−x)/(1+x²).",
    "Integra por separado. La fracción con numerador −x aporta −ln(1+x²)/2 y la de numerador 1 aporta arctan x. En cero estos términos se anulan, de modo que C=5."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-d4d89a4954-p2-4": {
  "topics": [
   "Matrices y determinantes"
  ],
  "solution": {
   "source": "IA",
   "result": "A⁴=I. A³¹=−A=[[0,1],[−1,0]]. El determinante vale 16.",
   "steps": [
    "A²=−I, de modo que A⁴=I y las potencias se repiten cada cuatro. 31 deja resto 3.",
    "det A=det Aᵗ=1. El escalar 4 multiplica por 4² el determinante de la matriz de orden 2."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-d4d89a4954-p2-5": {
  "topics": [
   "Matrices y determinantes"
  ],
  "solution": {
   "source": "IA",
   "result": "det X=⁵√8. Y=[[4,0],[−5/2,1/2]].",
   "steps": [
    "det A=2 y det B=4. La primera igualdad da 2(det X)⁵=16. Se obtiene la raíz quinta real de 8.",
    "A y B son invertibles. Multiplica por A⁻³ a la izquierda y por B a la derecha: Y=A⁻¹B. Usa A⁻¹=(1/2)·[[4,−2],[−3,2]] y efectúa el producto."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-d4d89a4954-p2-6": {
  "topics": [
   "Geometría del espacio"
  ],
  "solution": {
   "source": "IA",
   "result": "Distancia √14/2. Plano −x+2y−4z=0.",
   "steps": [
    "Pon y=z=t y x=−2t. La recta pasa por el origen y tiene dirección v=(−2,1,1). La distancia es ‖v×OP‖/‖v‖=√21/√6.",
    "v×OP=(−1,2,−4) sirve de normal al plano y el origen fija el término independiente en cero."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 },
 "matematicas-2025-d4d89a4954-p2-7": {
  "topics": [
   "Probabilidad"
  ],
  "solution": {
   "source": "IA",
   "result": "a) 5 %. b) 186/950 ≈ 19,58 %.",
   "steps": [
    "Aplica la probabilidad total: 0,20·0,07 + 0,50·0,06 + 0,30·0,02 = 0,05.",
    "La probabilidad de que un bolígrafo proceda de Almería y sea correcto es 0,20·0,93. Divídela por P(correcto)=0,95."
   ],
   "review": "Resolución propia del enunciado oficial de Andalucía, 2025."
  }
 }
,
 "matematicas-2025-b86eda40ec-p1-1": {
  "topics": ["Sistemas de ecuaciones"],
  "solution": {
   "result": "El jersey cuesta 20 €. En a) la camisa queda indeterminada. Con los descuentos, la camisa cuesta 25 € y el pantalón 35 €.",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "Si J, C y P son los precios, C + P = 3J y J + C + P = 80. Así, 4J = 80 y C + P = 60.",
    "Tras el descuento, 14 + 0,60C + 0,80(60 − C) = 57. Sale C = 25 y por tanto P = 35."
   ]
  }
 },
 "matematicas-2025-b86eda40ec-p1-2": {
  "topics": ["Límites"],
  "solution": {
   "result": "a = 1 y el límite vale 2.",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "El denominador tiene desarrollo x²/2 + O(x³) cerca de cero. En el numerador, sen x − ax + 2 − 2 cos x = (1 − a)x + x² + O(x³).",
    "Para un límite finito debe anularse el término lineal. Con a = 1, divide los dos desarrollos por x² y toma el límite."
   ]
  }
 },
 "matematicas-2025-b86eda40ec-p2-4": {
  "topics": ["Geometría del espacio"],
  "solution": {
   "result": "a) m = 5 o m = −4. b) Distancia 2/√5 unidades.",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "El volumen del tetraedro es el valor absoluto del producto mixto dividido por seis. El determinante de OA, OB y OC es 4m − 2. Resuelve 4m − 2 = ±18.",
    "Si m = 0, AB = (1,0,2) y AC = (2,1,4). Su producto vectorial es (−2,0,1). El plano por A cumple −2x + z + 2 = 0. Sustituye el origen y divide el valor absoluto por √5."
   ]
  }
 },
 "matematicas-2025-b86eda40ec-p2-5": {
  "topics": ["Geometría del espacio"],
  "solution": {
   "result": "a) 2x − 2y + z = 1. b) (x,y,z) = (1,1,1) + t(−2,−1,2).",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "En r toma A = (1,2,3) y v = (1,2,2). El producto vectorial de v y A − P da (2,−2,1), normal al plano.",
    "El pie H = A + λv debe cumplir (H − P)·v = 0. Queda 6 + 9λ = 0, luego H = (1/3,2/3,5/3). Multiplica H − P por 3 para obtener la dirección indicada."
   ]
  }
 },
 "matematicas-2025-b86eda40ec-p2-6": {
  "topics": ["Integrales"],
  "solution": {
   "result": "f(x) = exp(x − 1) − x ln x − x, para x > 0.",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "Integra dos veces: f′(x) = exp(x − 1) − ln x + C y f(x) = exp(x − 1) − x ln x + x + Cx + D.",
    "De f(1) = 0 sale C + D = −2. De f(2) = e − 2 − 2 ln 2 sale 2C + D = −4. Por tanto C = −2 y D = 0."
   ]
  }
 },
 "matematicas-2025-b86eda40ec-p2-7": {
  "topics": ["Probabilidad"],
  "solution": {
   "result": "a) 280 497/283 176 ≈ 0,99054. b) 2679/119 062 ≈ 0,02250.",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "La tabla contiene 283 176 vehículos. El único caso excluido de «moto o apto» es «coche no apto», así que P = 1 − 2679/283 176.",
    "Para la condicional cambia el denominador: solo hay 116 383 + 2679 = 119 062 coches. Divide los coches no aptos entre esa cifra."
   ]
  }
 },
 "matematicas-2025-c6e7a0df74-p1-1": {
  "topics": ["Sistemas de ecuaciones"],
  "solution": {
   "result": "Sí: (1,15,6). Todas las posibilidades son (t,17 − 2t,5 + t) con t entero de 1 a 8 si los naturales empiezan en 1. Si incluyen 0, se añade (0,17,5).",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "Resta dos veces x + y + z = 22 a 4x + 3y + 2z = 61: queda 2x + y = 17. Despeja y y sustituye para obtener z.",
    "El primer valor nunca llega a 15. Imponer y = 15 da t = 1. Imponer z = 15 daría t = 10 e y negativa. Por ejemplo (2,13,7) también satisface ambas sumas."
   ]
  }
 },
 "matematicas-2025-c6e7a0df74-p1-2": {
  "topics": ["Integrales"],
  "solution": {
   "result": "F(x) = arctan(x + 1).",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "Completa el cuadrado: x² + 2x + 2 = (x + 1)² + 1. Con u = x + 1, una primitiva es arctan u + C.",
    "F(0) = arctan 1 + C = π/4 exige C = 0. Al derivar recuperas el integrando."
   ]
  }
 },
 "matematicas-2025-c6e7a0df74-p1-3": {
  "topics": ["Integrales"],
  "solution": {
   "result": "k = 1.",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "Una primitiva de exp(x − k)(x − 2) es exp(x − k)(x − 3), como se comprueba por derivación.",
    "Al evaluar entre 1 y 3 queda 2 exp(1 − k). Igualando a 2 se obtiene 1 − k = 0."
   ]
  }
 },
 "matematicas-2025-c6e7a0df74-p2-4": {
  "topics": ["Geometría del espacio"],
  "solution": {
   "result": "a) m = −8. b) Distancia 32/√69.",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "La dirección de r es (1,−1,1) × (1,2,−1) = (−1,2,3). Para ser paralela al plano debe ser perpendicular a (m,−1,−2): −m − 8 = 0.",
    "El punto (3,1,1) pertenece a r. Para m = −8 no pertenece al plano. Su distancia es el valor absoluto de −8·3 − 1 − 2 − 5 dividido por √(64 + 1 + 4)."
   ]
  }
 },
 "matematicas-2025-c6e7a0df74-p2-5": {
  "topics": ["Geometría del espacio"],
  "solution": {
   "result": "a) Son rectas que se cruzan sin cortarse. b) Un plano pedido es 30x − 23y + 51z = 118.",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "Toma R = (−1,−2,2), S = (1,2,−3), u = (4,3,−1), v = (−1,1,−2). Se tiene u × v = (−5,9,7). Su producto escalar con S − R es −9: no son coplanarias.",
    "El plano contiene r y la dirección de la perpendicular común u × v. Una normal es u × (u × v) = (30,−23,51). Imponer el paso por R da el término independiente 118."
   ]
  }
 },
 "matematicas-2025-c6e7a0df74-p2-6": {
  "topics": ["Límites"],
  "solution": {
   "result": "a = −1 y b = 1/2.",
   "source": "IA",
   "review": "Resolución propia del enunciado de Andalucía, 2025.",
   "steps": [
    "En el numerador, el coeficiente de x es a + 1, y el de x² es 1 + a/2. El denominador empieza en bx² + x³/6 + O(x⁵).",
    "Para que exista el límite pedido debe desaparecer el término lineal: a = −1. Entonces queda (x²/2 + O(x³))/(bx² + O(x³)). El valor 1 obliga a b = 1/2."
   ]
  }
 }
,
 "matematicas-2023-a53914a49c-p1-3": {
  "solution": {
   "source": "IA",
   "result": "f(x)=x² ln x−x²+1.",
   "steps": [
    "Integra f″: f′=2x ln x−x+C. En x=e vale e+C, luego C=0.",
    "Una segunda integración por partes da x² ln x−x²+D. Como f(1)=0, D=1."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2023-5fdba4476a-p1-1": {
  "solution": {
   "source": "IA",
   "result": "a=−4. Para a=0: asíntotas x=−1 e y=0.",
   "steps": [
    "Por la regla del cociente, f′(0)=(4−3a)/16=1.",
    "Al acercarse a −1 por la derecha, el numerador tiende a −∞ y el denominador a 1. En +∞, el logaritmo crece más despacio que 3x+4."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2023-5fdba4476a-p1-3": {
  "solution": {
   "source": "IA",
   "result": "F(x)=(x+1) arctan(√x)−√x+1.",
   "steps": [
    "Usa t=√x, dx=2t dt. Integra 2t arctan(t) por partes: t² arctan(t)−∫t²/(1+t²)dt.",
    "La integral restante vale t−arctan(t). Deshaz el cambio; F(0)=1 fija la constante."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2023-1b06eecc09-p1-1": {
  "solution": {
   "source": "IA",
   "result": "Máximo absoluto 1/2 en x=0; no hay mínimo absoluto. Límite: 0.",
   "steps": [
    "Por media aritmética y geométrica, eˣ+e⁻ˣ≥2, con igualdad solo en 0. La función es positiva, pero se acerca a cero por ambos extremos.",
    "Para x>0, 0≤x²f(x)≤x²/eˣ→0."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2023-1b06eecc09-p1-2": {
  "solution": {
   "source": "IA",
   "result": "Abscisas ±2/√3. En (0,5), tangente y=5−2x; normal y=5+x/2.",
   "steps": [
    "La pendiente de la secante es (9−1)/4=2. Iguala 3x²−2=2.",
    "f″=6x cambia de signo en cero. Allí f′=−2; la pendiente normal es 1/2."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2023-1b06eecc09-p1-3": {
  "solution": {
   "source": "IA",
   "result": "Área: 1 unidad cuadrada.",
   "steps": [
    "Cerca de cero f=x−x²; la tangente es y=x. La otra rama es x²−x, que corta la tangente en x=2.",
    "Integra la diferencia superior menos inferior: ∫₀¹ x² dx+∫₁² (2x−x²)dx=1/3+2/3."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2023-ffd760f49a-p1-1": {
  "solution": {
   "source": "IA",
   "result": "Máximo interior en π/4: e^(π/4)/√2. Mínimo absoluto en 5π/4: −e^(5π/4)/√2. Máximo absoluto en 2π: e^(2π). Tangente: y=−e^(π/2)(x−π/2).",
   "steps": [
    "El tramo lineal crece de −9 a 1. La derivada del segundo tramo es eˣ(cos x−sen x): cambia de + a − en π/4 y de − a + en 5π/4.",
    "Compara estos valores con los extremos del dominio; −2 es además mínimo lateral y 2π máximo lateral. En π/2 la ordenada es 0."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-fc7d7387c1-p1-1": {
  "solution": {
   "source": "IA",
   "result": "b=−1, a=2. Es derivable en ℝ salvo en 0.",
   "steps": [
    "Continuidad en 0 exige b=−1. En el tramo derecho f′=(a−ax−2b)/(x+1)³. Su cero en 2 da a=2; allí cambia de + a −.",
    "Los tramos son suaves por separado. En 0 la derivada izquierda vale −1 y la derecha 4, por lo que no existe la derivada."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-fc7d7387c1-p1-2": {
  "solution": {
   "source": "IA",
   "result": "a=10√2 m y b=10√2/π m.",
   "steps": [
    "La longitud recta es 2a; los semicírculos suman una circunferencia de diámetro b. Coste: 20a+20πb.",
    "Del área ab=200/π sale C(a)=20a+4000/a. C′=20−4000/a² se anula en a=10√2. C″=8000/a³>0 certifica mínimo; sustituye para obtener b."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-b69f8e5895-p1-1": {
  "solution": {
   "source": "IA",
   "result": "a=−1 y b=4. En x=2 la tangente es y=√2−(x−2)/(2√2).",
   "steps": [
    "La continuidad en 0 exige √b=2. En x=2 se requiere √(2a+4)=√2.",
    "Al derivar la raíz por la izquierda se obtiene −1/(2√2), igual que la pendiente del tramo lineal derecho."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-b69f8e5895-p1-2": {
  "solution": {
   "source": "IA",
   "result": "Decrece antes de 0 y crece después. Inflexiones en (−1,ln 2) y (1,ln 2).",
   "steps": [
    "f′=2x/(1+x²) tiene el signo de x.",
    "f″=2(1−x²)/(1+x²)²: curva hacia arriba entre −1 y 1 y hacia abajo en los dos intervalos exteriores."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-b69f8e5895-p1-3": {
  "solution": {
   "source": "IA",
   "result": "Crece de 0 a π/2 y de 3π/2 a 2π; decrece entre π/2 y 3π/2. Tangente y=−4−2π(x−π).",
   "steps": [
    "Por el teorema fundamental F′(x)=2x cos x. En el interior su signo coincide con el del coseno.",
    "Una primitiva es 2t sen t+2cos t. Al evaluar entre 0 y π resulta −4; F′(π)=−2π."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-b69f8e5895-p1-4": {
  "solution": {
   "source": "IA",
   "result": "π/4−1/2.",
   "steps": [
    "Integra por partes con u=arctan x y dv=x dx: el término de borde es π/8.",
    "Resta (1/2)∫₀¹ x²/(1+x²)dx=(1/2)(1−π/4)."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-45ab3b72f8-p1-2": {
  "solution": {
   "source": "IA",
   "result": "Máximo absoluto e^(2π) en 2π y mínimo −e^(3π/2) en 3π/2. Tangente horizontal y=−e^(3π/2); normal vertical x=3π/2.",
   "steps": [
    "La derivada se simplifica a 2eˣ cos x. Sus ceros interiores son π/2 y 3π/2.",
    "Compara 1, e^(π/2), −e^(3π/2) y e^(2π). En el mínimo la pendiente es cero."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-45ab3b72f8-p1-3": {
  "solution": {
   "source": "IA",
   "result": "Área total: 2 unidades cuadradas.",
   "steps": [
    "La pendiente en 0 es −1; la normal es y=x. Resuelve x³−x=x: x=0, ±√2.",
    "Los recintos son simétricos. Calcula 2∫₀^√2(2x−x³)dx=2."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-b2a1f036ca-p1-1": {
  "solution": {
   "source": "IA",
   "result": "λ=2, μ=3/2. Tangente: y=e²−e−1+(e+1)(x−1).",
   "steps": [
    "El término lineal de e^(λx)−eˣ−x es (λ−2)x: debe anularse. Con λ=2 el término cuadrático es (4−1)x²/2.",
    "En x=1 el numerador es e²−e−1 y su derivada 2e²−e−1. Al derivar el cociente y evaluar queda e+1."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 },
 "matematicas-2022-b2a1f036ca-p1-2": {
  "solution": {
   "source": "IA",
   "result": "Asíntotas x=−2 e y=x−6. Normal: y=1/4+(8/3)x.",
   "steps": [
    "El numerador no se anula en −2. Al dividir por (x+2)³ el cociente es x−6 y el resto tiene grado menor que 3.",
    "f(0)=1/4 y f′(0)=−3/8; la pendiente de la normal es 8/3."
   ],
   "review": "Resolución propia del enunciado andaluz."
  }
 }
};
