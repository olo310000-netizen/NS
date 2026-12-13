const solve = (result:string, steps:string[], topics:string[]) => ({
  solution:{source:'IA',result,steps,review:'Resolución propia del examen oficial de Andalucía · Ordinaria de 2026. Los criterios de corrección se enlazan aparte.'},
  topics,
});

export const technicalSolutions = {
  'fisica-2026-72d7d20cf0-p1-A': solve(
    'a) i) Falso; ii) verdadero. b) Trabajo del rozamiento: −127,3 J. Energía cinética final: 166,7 J. Rapidez: 4,71 m/s.',
    [
      'a) La condición es que el trabajo de las fuerzas no conservativas sea nulo, no que lo sea la fuerza neta. En caída libre, por ejemplo, el peso no se anula y la energía mecánica se conserva. Si solo actúan fuerzas conservativas, Δ(K+U)=0.',
      'b.i) El peso apunta hacia abajo, la normal es perpendicular a la pendiente y el rozamiento apunta cuesta arriba. N=mg cos30° y la longitud recorrida es 2/sen30°=4 m. Wᵣ=−0,25·15·9,8·cos30°·4=−127,3 J.',
      'b.ii) Kfinal=mgh+Wᵣ=294−127,3=166,7 J. v=√(2K/m)=4,71 m/s.',
    ], ['Campo gravitatorio'],
  ),
  'fisica-2026-72d7d20cf0-p1-B': solve(
    'a1) Ambas falsas. a2) v=|q|√(k/md); si se duplican ambas cargas, v se duplica. b1) Φ=10⁻³cos(50πt) Wb; ε=0,05π sen(50πt) V; I=0,005π sen(50πt) A, alterna. b2) r=158 m; F≈2,88·10⁻¹⁹ N, repulsiva.',
    [
      'a1) Un campo no nulo paralelo a la superficie produce flujo cero. Una espira fija con flujo no nulo pero constante tampoco tiene fem: ε=−dΦ/dt.',
      'a2) Desde reposo, mv²/2=kq²/d−kq²/(2d). Despejando resulta v=|q|√[k/(md)], por lo que al duplicar q se duplica la rapidez.',
      'b1) El área es 4·10⁻³ m² y 1500 rpm son 25 Hz. Tomamos el vector normal paralelo a B al principio, de modo que Φ=BA cos(2πft). Deriva el flujo con signo menos y divide la fem por 10 Ω. La corriente cambia de sentido cada medio período.',
      'b2) En el punto de retorno, mv₀²/2=k|Q|e/r. Sustituyendo se obtiene 158 m. La fuerza es k|Q|e/r² y es repulsiva porque ambas cargas son negativas.',
    ], ['Campo eléctrico','Campo magnético e inducción'],
  ),
  'fisica-2026-72d7d20cf0-p2-C': solve(
    'a1) Imagen virtual, derecha y menor. a2) v₂/v₁=1/2 y vₘáx,₂/vₘáx,₁=1. b1) f′=3,28 cm; imagen invertida de 1,27 mm. b2) Onda estacionaria; A de cada onda=0,005 m, rapidez=20 m/s; oscilación en x=0,10 m: 0.',
    [
      'a1) Un rayo paralelo al eje sale divergente y su prolongación hacia atrás pasa por el foco del lado del objeto. El rayo que atraviesa el centro no se desvía. Las prolongaciones se cortan entre la lente y ese foco.',
      'a2) La frecuencia no cambia al cruzar la frontera. Como v=λf, la rapidez de propagación se reduce a la mitad; como vₘáx=2πfA, la rapidez máxima de oscilación no cambia.',
      'b1) Tomando positivo a la derecha, s=−3,8 cm y s′=24,2 cm. 1/f′=1/s′−1/s da 3,28 cm. El aumento s′/s=−6,37 da altura −1,27 mm.',
      'b2) Es estacionaria: la amplitud depende de x y hay nodos. La identidad del producto seno por coseno descompone la onda en dos ondas de sentidos opuestos, cada una de amplitud 0,005 m. ω/k=200π/(10π)=20 m/s. En x=0,10 m, sen(π)=0: ese punto nunca se mueve.',
    ], ['Ondas y vibraciones','Óptica'],
  ),
  'fisica-2026-72d7d20cf0-p2-D': solve(
    'a1) Roja: no hay emisión; amarilla al umbral: más fotoelectrones, no más energía máxima. a2) El protón tiene menor velocidad en i) y menor λ en ii). b1) Solo f₂; vₘáx≈2,52·10⁶ m/s. b2) Ambas: 1,20·10⁻²⁰ J; λₚ≈1,05·10⁻¹⁰ m; λₑ≈4,49·10⁻⁹ m.',
    [
      'a1) La luz roja tiene frecuencia inferior a la umbral: hf no alcanza el trabajo de extracción. A la frecuencia umbral, aumentar la intensidad aumenta el flujo de fotones y, si se recogen, la fotocorriente; la energía cinética máxima sigue siendo cero en el modelo ideal.',
      'a2) λ=h/p. Para igual λ tienen igual momento; la partícula más masiva se mueve más despacio. Para igual rapidez, la más masiva tiene mayor momento y, por tanto, menor λ.',
      'b1) El trabajo de extracción es 7,52·10⁻¹⁹ J. hf₁≈6,36·10⁻¹⁹ J no basta; hf₂≈3,65·10⁻¹⁸ J sí. Kₘáx=hf₂−W≈2,89·10⁻¹⁸ J y v=√(2K/mₑ).',
      'b2) Suponiendo que parten del reposo y que el campo acelera cada una, K=|q|ΔV=e·0,075=1,20·10⁻²⁰ J. Usa λ=h/√(2mK) con la masa de cada partícula.',
    ], ['Física cuántica'],
  ),
  'tecnologia-2026-d7e3ad2069-p1-1': solve(
    'Cilindrada total ≈649 cm³; cámara ≈33,1 cm³ por cilindro (≈66,3 cm³ entre ambos). Rendimiento ≈36,3 %.',
    [
      'La cilindrada unitaria es Vd=πD²L/4≈324,6 cm³. Al haber dos cilindros, la cilindrada total es 2Vd.',
      'La relación de compresión es (Vd+Vc)/Vc=10,8. Por tanto Vc=Vd/9,8≈33,1 cm³ por cilindro.',
      'En la prueba se trabaja a 6700 rpm y 64 N·m, no a la potencia máxima anunciada. P=M·2πn/60≈44,9 kW.',
      'En una hora el motor entrega unos 161,7 MJ. La gasolina consumida pesa 14,3·0,75=10,725 kg y aporta 445,1 MJ. η=161,7/445,1≈0,363.',
    ], ['Máquinas térmicas'],
  ),
  'tecnologia-2026-d7e3ad2069-p1-2': solve(
    'A (Brinell): huella ≈2,21 mm; fuerza 1300 kgf ≈12,75 kN. B (Charpy): resiliencia 0,654 J/mm² (65,4 J/cm²); altura final 0,50 m.',
    [
      'A.a) Usando la notación Brinell tradicional con carga 650 kgf y D=5 mm, HB=2F/[πD(D−√(D²−d²))]. Así D−√(D²−d²)=2·650/(π·5·160)=0,5173 mm y d≈2,21 mm.',
      'A.b) Para la misma bola y huella, la dureza es proporcional a la carga. Al duplicar HB, hay que duplicar F.',
      'B.a) La sección que queda bajo la entalla es 12(12−3)=108 mm². La energía absorbida es mg(hᵢ−h𝒻)=8·9,81·0,90=70,63 J. Divide entre 108 mm².',
      'B.b) La segunda sección resistente es 12(12−5)=84 mm². Con la misma resiliencia, la pérdida de altura es 0,90·84/108=0,70 m. Desde 1,20 m, sube hasta 0,50 m.',
    ], ['Materiales y ensayos'],
  ),
  'tecnologia-2026-d7e3ad2069-p1-3': solve(
    'A: v baja=1,00 m/s; Q≈169,6 L/min; p baja≈0,266 MPa; control manual en lazo cerrado. B: avance≈1561 N, retroceso≈1387 N; Q≈24,0 L/min; θ/θ*=G₁G₂/(1+G₁G₂H), θ/v=G₂/(1+G₁G₂H).',
    [
      'A.a1) Continuidad: el diámetro arriba es la mitad, el área la cuarta parte y abajo v=4/4=1 m/s. Q=4·π·0,03²/4 m³/s, que equivale a 169,6 L/min.',
      'A.a2) Bernoulli: p baja=p alta+ρg·6+ρ(4²−1²)/2=266360 Pa=0,26636 MPa.',
      'A.b) Consigna → comparación → persona (controlador) → válvula (actuador) → depósito (planta) → nivel real (salida). La escala devuelve el nivel a la persona; el caudal de riego es la perturbación que modifica el nivel.',
      'B.a) El área de avance es π·0,06²/4; en retroceso resta el área del vástago de 0,02 m. F real=0,92·p·A. Cada ciclo llena ambos volúmenes: Q=(A avance+A retroceso)·0,25·18, convertido a litros/minuto.',
      'B.b) Con retroalimentación negativa y viento sumado antes de G₂, θ=G₂[G₁(θ*−Hθ)+v]. Agrupa los términos con θ y anula, por separado, la otra entrada para cada función de transferencia.',
    ], ['Neumática e hidráulica','Control y automatización'],
  ),
  'tecnologia-2026-d7e3ad2069-p2-4': solve(
    'A: Z=50−j32,25 Ω, |Z|≈59,50 Ω; I≈3,87 A; Vᵣ≈193,3 V, Vₗ≈121,4 V, V꜀≈246,1 V; P≈747 W, Q≈−482 var, S≈889 VA. B: f=¬a·b + a·c.',
    [
      'A.a) Tomando fase inicial nula, v(t)=230√2 sen(100πt) V. Xₗ=ωL=31,42 Ω y X꜀=1/(ωC)=63,66 Ω. El triángulo tiene base 50 Ω, cateto reactivo de 32,25 Ω hacia abajo e hipotenusa 59,50 Ω: el circuito es capacitivo.',
      'A.b) En serie circula la misma intensidad eficaz, 230/|Z|. Las caídas eficaces son IR, IXₗ e IX꜀; no se suman escalarmente porque tienen fases diferentes.',
      'A.c) P=I²R, Q=I²(Xₗ−X꜀), S=VI. El signo negativo de Q corresponde al carácter capacitivo.',
      'B.a) En orden 000,001,010,011,100,101,110,111, las salidas son 0,0,1,1,0,1,0,1.',
      'B.b/c) Karnaugh: agrupa 2 y 3 para obtener ¬a·b; agrupa 5 y 7 para obtener a·c. Usa una NOT para a, dos AND para ambos términos y una OR para combinarlos.',
    ], ['Electricidad y electrónica','Lógica digital'],
  ),
};
