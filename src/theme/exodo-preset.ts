import { definePreset, palette } from "@primeuix/themes";
import Aura from "@primeuix/themes/aura";

const primary = palette("#081534");
const success = palette("#388E3C");
const danger = palette("#dc143c");
const warn = palette("#daa520");
const help = palette("#7c4dff");
const hazard = palette("#E65100");
const secondary = palette("#546E7A");

// Escala neutra azul-acinzentada: 500 já passa AA (5,4:1) em texto sobre branco
// e o 950 é o navy da marca. Antes a paleta do navy deixava o 500 quase preto.
const surface = {
  0: "#ffffff",
  50: "#f5f7fa",
  100: "#e8ecf2",
  200: "#d3dae5",
  300: "#b0bccf",
  400: "#8493ad",
  500: "#5b6b86",
  600: "#46546d",
  700: "#343f54",
  800: "#232c3e",
  900: "#121a2b",
  950: "#081534",
};

const ExodoPreset = definePreset(Aura, {
  primitive: {
    green: success,
    red: danger,
    yellow: warn,
    purple: help,
    blue: primary,
    orange: hazard,
    gray: secondary
  },
  semantic: {
    // cantos um pouco mais arredondados em campos (input, select, datepicker...) e botões
    formField: {
      borderRadius: "0.375rem",
    },
    colorScheme: {
      light: {
        primary,
        surface,
        content: {
          background: "{surface.0}",
          color: "{surface.950}",
        },
      },
    },
  },
  // Tokens próprios usados nos botões de severidade (ex.: {success.600}).
  extend: { success, danger, warn, help },
  components: {
    button: {
      root: {
        borderRadius: "0.375rem",
        paddingX: "1rem",
      },
      colorScheme: {
        light: {
          root: {
            success: {
              background: "{success.600}",
              hoverBackground: "{success.700}",
              activeBackground: "{success.800}",
              borderColor: "{success.600}",
              hoverBorderColor: "{success.700}",
              activeBorderColor: "{success.800}",
              color: "#ffffff",
              hoverColor: "#ffffff",
              activeColor: "#ffffff",
              focusRing: {
                color: "{success.600}",
                shadow: "none",
              },
            },
            danger: {
              background: "{danger.500}",
              hoverBackground: "{danger.600}",
              activeBackground: "{danger.700}",
              borderColor: "{danger.500}",
              hoverBorderColor: "{danger.600}",
              activeBorderColor: "{danger.700}",
              color: "#ffffff",
              hoverColor: "#ffffff",
              activeColor: "#ffffff",
              focusRing: {
                color: "{danger.500}",
                shadow: "none",
              },
            },
            help: {
              background: "{help.500}",
              hoverBackground: "{help.600}",
              activeBackground: "{help.700}",
              borderColor: "{help.500}",
              hoverBorderColor: "{help.600}",
              activeBorderColor: "{help.700}",
              color: "#ffffff",
              hoverColor: "#ffffff",
              activeColor: "#ffffff",
              focusRing: {
                color: "{help.500}",
                shadow: "none",
              },
            },
            warn: {
              background: "{warn.500}",
              hoverBackground: "{warn.400}",
              activeBackground: "{warn.300}",
              borderColor: "{warn.500}",
              hoverBorderColor: "{warn.400}",
              activeBorderColor: "{warn.300}",
              color: "{surface.950}",
              hoverColor: "{surface.950}",
              activeColor: "{surface.950}",
              focusRing: {
                color: "{warn.500}",
                shadow: "none",
              },
            },
          },
        },
      },
    },
    tag: {
      colorScheme: {
        light: {
          warn: {
            background: '{yellow.100}',
            color: '{yellow.800}'
          },
        },
      }
    },
    floatlabel: {
      root: { active: { fontSize: "0.75rem" } },
      in: { active: { top: "0.375rem" } },
    },
    rating: {
      icon: {
        // Ícones precisam de 3:1 sobre branco: yellow.600 = 3,07:1.
        color: '{yellow.600}',
        hoverColor: '{yellow.700}',
        activeColor: '{yellow.600}'
      }
    },
    // itens do menu (topo e submenus) com mais respiro
    menubar: {
      // itens do topo usam baseItem (o padrão é 4px 10px); os dos submenus usam item
      baseItem: {
        padding: "0.6rem 1rem",
      },
      item: {
        padding: "0.7rem 1rem",
      },
      submenu: {
        padding: "0.5rem",
        gap: "0.25rem",
      },
    },
    card: {
      body: {
        padding: "1rem"
      }
    },
    carousel: {
      indicatorList: {
        padding: '0',
        gap: '0',
      },
      indicator: {
        // área de toque de 24px; a bolinha de 8px é desenhada pelo style.css
        width: '1.5rem',
        height: '1.5rem',
      }
    },
  },
});

export default ExodoPreset;
