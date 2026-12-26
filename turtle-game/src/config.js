const runtimeEnv = import.meta.env || {};

export const CONFIG = {
  canvasMaxSize: 960,
  desktopHexRadius: 80,
  mobileHexRadius: 44,
  mobileBreakpoint: 500,
  boardLayout: {
    edgePadding: 12,
    hudGap: 8,
    minTapRadius: 26
  },

  // Local fallback için duruyor. Asıl kayıt artık Supabase.
  saveKey: "zen-kaplumbaga-progress-v1",

  turtle: {
    scaleReference: 43,
    maxScale: 1.06,
    offsetXRatio: 0.32,
    offsetYRatio: 0.20
  },

  performance: {
    sampleSize: 120,
    evaluationIntervalMs: 2500,
    downgradeWindows: 2,
    upgradeWindows: 4,
    thresholds: {
      highToMedium: 52,
      mediumToLow: 40,
      mediumToHigh: 57,
      lowToMedium: 50
    },
    profiles: {
      high: {
        renderScale: 1,
        minPixelRatio: 1.75,
        maxPixelRatio: 2.5,
        flowStreakCount: 5,
        bubbleCount: 2,
        particleScale: 1,
        wakeTrailStep: 1,
        menuFps: 30
      },
      medium: {
        renderScale: 0.94,
        minPixelRatio: 1.5,
        maxPixelRatio: 2,
        flowStreakCount: 4,
        bubbleCount: 1,
        particleScale: 0.66,
        wakeTrailStep: 2,
        menuFps: 24
      },
      low: {
        renderScale: 0.88,
        minPixelRatio: 1.25,
        maxPixelRatio: 1.75,
        flowStreakCount: 2,
        bubbleCount: 0,
        particleScale: 0.4,
        wakeTrailStep: 3,
        menuFps: 20
      }
    }
  },

  supabase: {
    url: runtimeEnv.VITE_SUPABASE_URL || "https://dcpmbjmjlaafrwzxlmsx.supabase.co",
    anonKey: runtimeEnv.VITE_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRjcG1iam1qbGFhZnJ3enhsbXN4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1NzgwNDksImV4cCI6MjA5OTE1NDA0OX0.fPmyjagZZ-b4g6zmRcHFsRDehjYv9wcLdUIkMgWNLkg"
  },

  difficulty: {
    getMapRadius(level) {
      return level >= 3 ? 3 : 2;
    },

    getActiveTileCount(level, mapRadius, totalTileCount) {
      if (mapRadius === 2) {
        return Math.min(10 + level, 13, totalTileCount);
      }

      return Math.min(14 + level, 32, totalTileCount);
    },

    getExtraLoopChance(level) {
      if (level < 6) return 0.00;
      if (level < 12) return 0.10;
      return Math.min(0.14, 0.12 + (level - 12) * 0.002);
    },

    getTargetMoves(activeTileCount, level) {
      return Math.ceil(activeTileCount * 2.2 + Math.min(level, 12));
    }
  },

  colors: {
    activeTile: "#ffe199",
    activeTileTop: "#fffbe1",
    activeTileBottom: "#ffc36c",
    activeSolvedTile: "#abec81",
    solvedTileTop: "#e4ffb5",
    solvedTileBottom: "#65d69c",
    inactiveTile: "rgba(225, 211, 176, 0.66)",
    inactiveTileTop: "rgba(255, 239, 204, 0.82)",
    inactiveTileBottom: "rgba(176, 143, 91, 0.62)",
    inactiveStroke: "rgba(122, 73, 62, 0.34)",
    solvedStroke: "#37a67d",
    idleStroke: "#dd9951",
    tileShadow: "#08577366",
    tileSide: "#c98343",
    solvedTileSide: "#299b74",
    tileHighlight: "rgba(255, 249, 229, 0.82)",
    tileTexture: "rgba(112, 69, 45, 0.16)",
    tileTextureLight: "rgba(255, 247, 211, 0.22)",
    tileTextureShade: "rgba(103, 66, 41, 0.12)",
    sandSpeck: "rgba(143, 91, 52, 0.52)",
    stoneTop: "#bbb39d",
    stoneShade: "#70685c",
    stoneWarm: "#c29a70",
    stoneLight: "#eee3ca",
    grassLight: "#b3c953",
    grassDark: "#58782e",
    wildflowerStem: "#6c7b35",
    wildflowerPink: "#ff556d",
    wildflowerYellow: "#d8a13b",
    wildflowerLavender: "#ff8d81",
    wildflowerWhite: "#fff8e8",
    channelBank: "#fff4ca",
    channelBedIdle: "#365871",
    channelBedActive: "#126e77",
    channelBedShadow: "#064a88",
    matchedWater: "#00e7fa",
    matchedWaterDeep: "#038ecf",
    matchedWaterLight: "#8afaff",
    idleWater: "#91aab7",
    idleWaterDeep: "#627c90",
    idleWaterLight: "#b3c9bd",
    waterHighlight: "#ffffff",
    waterRefraction: "#efffff66",
    waterShade: "rgba(4, 74, 84, 0.24)",
    turtleWaterShadow: "rgba(25, 100, 105, 0.38)",
    turtleWake: "rgba(244, 249, 224, 0.80)",
    sourceCore: "#ecffff",
    sinkCore: "#08375a",
    connectionGlow: "#fcff9f",
    turtleOutline: "#074c4a",
    turtleSkin: "#80d768",
    turtleSkinLight: "#dcff8c",
    turtleSkinSpot: "#1b9959",
    turtleShell: "#0a9c64",
    turtleShellLight: "#94ed4e",
    turtleShellDark: "#006459",
    turtleShellSeam: "#ffd661",
    flowerPetal: "#ff594f",
    flowerCenter: "#ffda50",
    endpointCenter: "#ffa419"
  }
};
