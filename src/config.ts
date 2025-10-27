import { Commitment, Connection, Keypair, PublicKey } from "@solana/web3.js";
import "dotenv/config";

export const REDIS_URI = process.env.REDIS_URI || "redis://localhost:6379";
export const rpcUrl: string =
  process.env.RPC_URL || "https://api.mainnet-beta.solana.com";
export const wssUrl: string =
  process.env.WSS_URL || "ws://api.mainnet-beta.solana.com";

export const connection = new Connection(rpcUrl, { wsEndpoint: wssUrl });
export const COMMITMENT_LEVEL = 'confirmed' as Commitment;
export const PUMP_WALLET = new PublicKey("39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg");
export const MOONSHOOT_WALLET = new PublicKey("CGsqR7CTqTwbmAUTPnfg9Bj9GLJgkrUD9rhjh3vHEYvh");
export const CLOSE_WSOL = new PublicKey("8bsCmLYR2q7cBqjRN7V8v4Esgn7n8hPnVPWU2hy2wW4v");
export const blockEngineUrl = "tokyo.mainnet.block-engine.jito.wtf"

export const TG_BOT_TOKEN = process.env.BOT_TOKEN;
export const BITQUERY_TOKEN = process.env.BITQUERY_TOKEN;
export const BITQUERY_APIKEY = process.env.BITQUERY_APIKEY;
export const TG_USERNAME = process.env.TG_USERNAME;

export const MC_CONDITION = {
  Entry: {
    Step: 1,
    MC: 130_000,
    Stop_Lose: -0.3
  },
  Sell1: {
    Step: 2,
    Profit: 0.7, Amount: 0.2,
    Stop_Lose: -0.3
  },
  Sell2: {
    Step: 3,
    Profit: 1.3, Amount: 0.4,
    Stop_Lose: -0.3
  },
  Sell3: {
    Step: 4,
    Profit: 2.5, Amount: 0.5,
    Stop_Lose: -0.3
  },
  Sell4: {
    Step: 5,
    Profit: 10, Amount: 1,
    Stop_Lose: -0.3
  }
}

export const MAX_CHECK_JITO = 20;
export const GasFee = 0.0001
export const CU = 100_000

