# Navidad para Sofía · Jardín 3D de Morfoelasticidad

Aplicación web interactiva en **HTML / CSS / JavaScript (ES Modules)** con **Three.js vía CDN** que presenta un árbol de Navidad 3D decorado con luces parpadeantes, adornos, nieve y **6 cartas navideñas interactivas**. Al hacer clic en cada carta (directamente sobre el árbol 3D o desde la barra inferior), se despliega un panel elegante con un mensaje navideño y una **simulación 3D interactiva de una flor** basada estrictamente en modelos físicos y matemáticos de morfoelasticidad vegetal.

---

## Cómo ejecutar el proyecto

Dado que la aplicación utiliza módulos ES (`import` / `export`) y carga `assets/data/cards.json` vía `fetch`, ejecútala con cualquier servidor estático local desde la raíz del repositorio:

```bash
# Opción 1: Python 3
python -m http.server 8080

# Opción 2: Node.js
npx serve .
```

Luego abre `http://localhost:8080` en tu navegador.

---

## Estructura del Repositorio

```text
Sofia_Navidad/
├── .gitignore
├── README.md
├── index.html                  # Escena principal del árbol 3D y panel modal de cartas
├── css/
│   └── styles.css              # Diseño invernal nocturno, glassmorphism y controles físicos
├── js/
│   ├── main.js                 # Escena 3D del árbol (Three.js), luces, adornos, nieve y raycasting
│   ├── cards.js                # Controlador de las 6 cartas y visor 3D interactivo de flores
│   └── morpho/                 # Módulos matemáticos puros (sin dependencia de Three.js)
│       ├── liang2011.js        # Carta 1: Lirio (apertura por crecimiento marginal)
│       ├── benamar2012.js      # Cartas 2 y 3: Corolas constantes K_G < 0 y K_G > 0
│       ├── huang_liu.js        # Carta 4: Cinta parabólica (n=2, transición torsión -> hélice)
│       ├── kitazawa2015.js     # Carta 5: Filotaxis dinámica (verticilos de 4 y 5 pétalos)
│       └── lugo2023.js         # Carta 6: Hibisco (pandeo bicapa cuticular e iridiscencia)
└── assets/
    └── data/
        └── cards.json          # Mensajes navideños, metadatos, ecuaciones y posición en el árbol
```

Cada archivo dentro de `js/morpho/` es un **módulo matemático puro** que expone sus parámetros físicos al inicio (`PARAMS`, `PARAMS_SURFINIA`, `PARAMS_BRUGMANSIA`) para facilitar su validación, ajuste y pruebas unitarias independientes de la vista.

---

## Mapa Científico de las 6 Cartas

### Carta I — Lirio (*Lilium casablanca*): Apertura por crecimiento marginal
- **Módulo:** `js/morpho/liang2011.js`
- **Referencia:** Liang, H., & Mahadevan, L. (2011). *Growth, geometry, and mechanics of a blooming lily*. PNAS, 108(14), 5516–5521.
- **Ecuaciones implementadas:**
  - Perfil longitudinal de crecimiento marginal:
    $$\varepsilon_{xx}^g(y) = g\left(\frac{y}{b}\right)^n + \gamma_e\,e^{-(b - |y|)/\ell_e}$$
  - Longitud intrínseca de la lámina elíptica lenticular ($t = t_0(1 - x^2/a^2 - y^2/b^2)$):
    $$L = \frac{ab}{t_0}\sqrt{\frac{1-\nu^2}{4 + 2\nu + 5(a^2/b^2 + b^2/a^2)}}$$
  - Sistema algebraico Föppl–von Kármán acoplado (Eqs. 11–13) y polinomio quíntico exacto en la deformación elástica $\beta$ (Eq. 21):
    $$\bar{\kappa}_x \bar{\kappa}_y - \bar{\kappa}_{x0}\bar{\kappa}_{y0} = -\beta - \beta_g$$
    $$(1 + \nu - \beta)(\bar{\kappa}_x + \bar{\kappa}_y) = (1 + \nu)(\bar{\kappa}_{x0} + \bar{\kappa}_{y0})$$
    $$(1 - \nu + \beta)(\bar{\kappa}_x - \bar{\kappa}_y) = (1 - \nu)(\bar{\kappa}_{x0} - \bar{\kappa}_{y0})$$
  - Bifurcación tridente exacta para $m = \bar{\kappa}_{x0}/\bar{\kappa}_{y0} = 1$:
    $$\beta_g^* = (1 - \nu) + \frac{1}{4}(1 - \nu)(3 + \nu)\bar{\kappa}_0^2$$
- **Parámetros expuestos (`PARAMS`):** `a = 3.0`, `b = 1.0`, `t0 = 0.1`, `nu = 0.3`, `kappaX0Bar = 0.55`, `kappaY0Bar = 1.0`, `betaG = 1.55`, `g = 0.35`, `n = 4`, `rippleScale = 0.085`.

---

### Carta II — Petunia / Surfinia ($K_{\mathrm{G}} < 0$): Pseudoesfera con borde rizado
- **Módulo:** `js/morpho/benamar2012.js` (`PARAMS_SURFINIA`, `generateSurfiniaCorolla`)
- **Referencia:** Ben Amar, M., Müller, M. M., & Trejo, M. (2012). *Petal shapes of sympetalous flowers: the interplay between growth, geometry and elasticity*. New J. Phys., 14, 085014.
- **Ecuaciones implementadas:**
  - Perfil isométrico axisimétrico de curvatura gaussiana negativa constante ($K_{\mathrm{G}} = -1\text{ cm}^{-2}$, Eq. 5):
    $$\tilde{\rho}(\tilde{s}) = \tilde{\rho}_0\cosh\tilde{s} + \cos\alpha\sinh\tilde{s}, \qquad (\partial_{\tilde{s}}\tilde{z})^2 + (\partial_{\tilde{s}}\tilde{\rho})^2 = 1$$
  - Singularidad de cúspide circular de Hilbert (Eqs. 7–8):
    $$\tilde{\rho}_c = \sqrt{\tilde{\rho}_0^2 + \sin^2\alpha}, \qquad \tilde{s}_c = \operatorname{arccosh}\!\left[\frac{\tilde{\rho}_0\tilde{\rho}_c - \cos\alpha}{\tilde{\rho}_0^2 - \cos^2\alpha}\right]$$
  - Energía total adimensional $\tilde{E}_T = (E_B + E_V)/\kappa$ con $n = 5$ nervaduras meridionales (Eq. 9) y ruptura axisimétrica (rizado del borde) al acercarse a $\tilde{s}_c$.
- **Parámetros expuestos (`PARAMS_SURFINIA`):** `KG = -1.0`, `rho0Tilde = 0.10`, `alpha = Math.PI / 2`, `sfFraction = 0.96`, `nVeins = 5`, `mSaddle = -0.5`, `bVein = 300`, `rimRuffleAmp = 0.16`.

---

### Carta III — *Brugmansia* ($K_{\mathrm{G}} > 0$): Campana con costillas marcadas y $n^*$ óptimo
- **Módulo:** `js/morpho/benamar2012.js` (`PARAMS_BRUGMANSIA`, `generateBrugmansiaCorolla`, `evaluateBrugmansiaEnergyVsN`)
- **Referencia:** Ben Amar, M., Müller, M. M., & Trejo, M. (2012), Figs. 4–5 y Eq. (14).
- **Ecuaciones implementadas:**
  - Partición por piezas en $n$ lóbulos esféricos idénticos unidos por nervaduras reforzadas de radio $\tilde{r}_0$ con geometría base $R_0^n = \tilde{\rho}_0\sin[\tilde{L}_0/(2\tilde{\rho}_0 n)]/\sin(\pi/n)$.
  - Balance energético entre regularización de crestas ($E_{\mathrm{ridges}}$, Eq. 14) y flexión de nervaduras ($E_V = \frac{B}{2}\int k^2\,ds$, $B = \pi r_0^4 Y_V/4$), reproduciendo el mínimo energético en $n^* \in \{4, 5, 6\}$ para $\tilde{h}/\tilde{r}_0 \simeq 2$.
- **Parámetros expuestos (`PARAMS_BRUGMANSIA`):** `KG = 1.0`, `nVeins = 5`, `hOverR0 = 2.1`, `r0Tilde = 0.02`, `L0Tilde = 1.5`, `sfTilde = 1.28`, `YS = 1.0`, `YV = 3.0`.

---

### Carta IV — Orquídea / Cinta morfoelástica: Transición torsión $\to$ hélice
- **Módulo:** `js/morpho/huang_liu.js`
- **Referencias:**
  - Huang, C., Wang, Z., Quinn, D., Suresh, S., & Hsia, K. J. (2018). *Differential growth and shape formation in plant organs*. PNAS, 115(49), 12359–12364.
  - Liu, H., Li, M., & Liu, D. (2025). *Morphoelastic ribbons: Differential growth-induced curvature and torsion*.
- **Ecuaciones implementadas:**
  - Crecimiento diferencial parabólico ($n = 2$):
    $$\varepsilon_g(y) = \beta\left(\frac{y}{W}\right)^2, \qquad G_{33}(X_2) = 1 + \xi\left(\frac{2X_2}{a}\right)^2$$
  - Tasa geométrica de torsión (Huang et al. Eq. 4):
    $$\alpha = \frac{\sqrt{2\beta + \beta^2}}{W}$$
  - Bifurcación primaria analítica de torsión (Liu et al. Eq. 64) y energía reducida 1D $\Pi(\varepsilon, K_1, K_2, K_3)$ (Eq. 59):
    $$\xi^* = 5\eta^2, \qquad \hat{K}_3 = \pm 2\sqrt{2}\sqrt{\xi - 5\eta^2}, \qquad \eta = \frac{h}{a}$$
  - Bifurcación secundaria a configuración helicoidal ($\xi^{**} \approx 5.3\eta^2$, retrasable por nervio central rígido) e integración exacta RK4 de la cinemática de cuaterniones (Eqs. 65–67).
- **Parámetros expuestos (`PARAMS`):** `eta = 0.08`, `xi = 0.075`, `nExponent = 2`, `W = 0.24`, `lengthOverWidth = 10`, `handedness = 1`, `stiffMidvein = false`.

---

### Carta V — Flor de 4 y 5 pétalos (*Silene coeli-rosa*): Iniciación secuencial dinámica
- **Módulo:** `js/morpho/kitazawa2015.js`
- **Referencia:** Kitazawa, M. S., & Fujimoto, K. (2015). *A Dynamical Phyllotaxis Model to Determine Floral Organ Number*. PLOS Comput. Biol., 11(5): e1004145.
- **Ecuaciones implementadas:**
  - Distancia euclidiana en polares (Eq. 1): $d_{ij} = \sqrt{R_0^2 + r_j^2 - 2R_0 r_j\cos(\theta - \theta_j)}$.
  - Potencial de iniciación con decaimiento temporal $\alpha \ge 0$ (Eq. 2):
    $$U_{\mathrm{ini}}(\theta) = \sum_{j=1}^{i-1} e^{-\alpha(i - j - 1)}\,e^{-d_{ij}/\lambda_{\mathrm{ini}}}$$
  - Repulsión mutua post-iniciación en $r_k \ge R_0$ (Eq. 3):
    $$U_{g,k}(r, \theta) = \sum_{j=1,\,j\neq k}^{i} e^{-d_{kj}/\lambda_g}$$
  - Barrera de potencial radial hacia adentro controlada por $R_0/(V\tau)$ y $\alpha$: para $\alpha = 0$ el 5.º primordio queda arrestado produciendo una flor **tetrámera (4 pétalos)**; para $\alpha = 2.0$ el 6.º primordio se arresta generando una flor **pentámera (5 pétalos)**.
- **Parámetros expuestos (`PARAMS`):** `R0 = 20.0`, `Vtau = 6.0`, `lambdaIni = 10.0`, `lambdaG = 10.0`, `alpha = 2.0`, `maxPrimordia = 10`.

---

### Carta VI — Hibisco (*Hibiscus trionum*): Micro-estrías cuticulares e iridiscencia
- **Módulo:** `js/morpho/lugo2023.js`
- **Referencia:** Lugo, C. A., Airoldi, C., Chen, C., Crosby, A. J., & Glover, B. J. (2023). *Morphoelastic modelling of pattern development in the petal epidermal cell cuticle*. J. R. Soc. Interface, 20: 20230001.
- **Ecuaciones implementadas:**
  - Leyes de escala de pandeo de bicapa (película cuticular de espesor $h$, módulo $E_f$ sobre sustrato $E_s$, $R = E_f/E_s$, Eqs. 1.1–1.2):
    $$\lambda_c = \gamma_1 h R^{1/3}, \qquad \varepsilon_c = \gamma_2 R^{-2/3}$$
  - Retraso del umbral por curvatura de turgencia celular y dispersión geométrica de longitud de onda (Eq. 2.5):
    $$\lambda_n^2 = \lambda^2 + (\Delta g_n)^2 + A^2(\Delta t_{x,n}^2 + \Delta t_{y,n}^2) + 2A(\Delta t_{x,n} - \lambda\Delta t_{y,n})$$
  - Shader GLSL físico basado en la ecuación de red de difracción $m\lambda_{\mathrm{opt}} = \lambda_c(\sin\theta_i + \sin\theta_r)$ sobre el dominio basal púrpura estriado del pétalo (contrastado con el dominio distal blanco-crema liso).
- **Parámetros expuestos (`PARAMS`):** `hNm = 112.0`, `R = 20.0`, `gamma1 = 4.356`, `gamma2 = 0.52`, `compressiveStrain = 0.22`, `turgorCurvature = 0.32`, `purpleDomainEnd = 0.44`.
