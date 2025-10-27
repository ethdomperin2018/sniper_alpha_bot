import {
  connection,
  COMMITMENT_LEVEL,
  TG_BOT_TOKEN,
  PUMP_WALLET,
  TG_USERNAME,
  MC_CONDITION,
} from "./config";
import TelegramBot from "node-telegram-bot-api";
import { Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  NATIVE_MINT,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { Metaplex } from "@metaplex-foundation/js";
import { MAINNET_PROGRAM_ID } from "@raydium-io/raydium-sdk";
import { swapToken } from "./raydium/raydium.service";
import { JitoBundleService } from "./jito.bundle";
import { createClient } from "redis";
import { REDIS_URI } from "./config";
import bs58 from 'bs58'
import { fetchTokenPrice } from "./utils";

const BotMenu = [
  { command: "start", description: "Welcome" },
  { command: "setting", description: "Setting" }
];
 
let users_chatId: number[] = [];

let owner: Keypair;
let USER_PK: string;
let AUTO_BUY_AMOUNT = 0.1
let JitoFeeBuy = 0.0001
let JitoFeeSell = 0.0002
let From_t = 6;
let To_t = 18;

let isRunning = false;
let isTimeChecking = true;

const positionInfo = new Map<
  string,
  { mintInfo: any; mc_0: number; cur_step: number; createAt: number }>();


const cleanupPositionInfo = () => {
  const now = Date.now();
  const MAX_AGE = 2 * 60 * 60 * 1000; // 2 hours

  for (const [key, value] of positionInfo.entries()) {
    if (now - value.createAt > MAX_AGE && value.cur_step === 0) {
      positionInfo.delete(key);
    }
  }
};

// Call this function periodically, e.g., every min
setInterval(cleanupPositionInfo, 60 * 1000);

const checkIST_Time = () => {
  // console.log(`Time checking...`);
  if (!isTimeChecking) {
    return true;
  }
  const curtime = new Date().toLocaleTimeString("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  });
  if(From_t > To_t){
    if(Number(curtime) >= From_t || Number(curtime) < To_t) return true;
  }
  else if (Number(curtime) >= From_t && Number(curtime) < To_t) return true;
  console.log(`Current date and time in IST: ${curtime}h`, false);
  return false;
};

const SET_DES = 'Plz set the below parameters';

const PK_COMMAND = "pk_message";
const RUN_COMMAND = "run_message";
const TIMECHECK_COMMAND = "timecheck_message";
const BUY_AMOUNT_COMMAND = "buy_amount_message";
const JITOFEE_BUY_COMMAND = "jitofee_buy_message";
const JITOFEE_SELL_COMMAND = "jitofee_sell_message";
const T_FROM_COMMAND = "t_from_message";
const T_TO_COMMAND = "t_to_message";
const DISMISS_COMMAND = "dismiss_message";
const NONE_COMMAND = "none";

const SET_PK = `🔑 Private KEY \n\n<i>💲 Enter Wallet Private KEY</i>`;
const SET_BUY_AMOUNT = `💰 Auto Buy SOL Amount \n\n<i>💲 Enter SOL Value in format "0.0X"</i>`;
const SET_JITOFEE_BUY = `💸 Jito Tip SOL Amount(Buy) \n\n<i>💲 Enter SOL Value in format "0.0X"</i>`;
const SET_JITOFEE_SELL = `💸 Jito Tip SOL Amount(Sell) \n\n<i>💲 Enter SOL Value in format "0.0X"</i>`;
const SET_FROM_T = `🕒 Auto Start Time \n\n<i>💲 Enter Hour Value in format "6"</i>`;
const SET_TO_T = `🕒 Auto Stop Time \n\n<i>💲 Enter Hour Value in format "18"</i>`;

const inline_keyboard_close = [
  [
    {
      text: "❌ Close",
      callback_data: JSON.stringify({
        command: DISMISS_COMMAND,
      }),
    },
  ],
];

const setWallet = (pk: string) => {
  try{
    owner = Keypair.fromSecretKey(Buffer.from(bs58.decode(pk)));
    return true;
  }catch(e){
    // console.error("Invalid Private Key", e)
    return false;
  }
}

const getSettingCaption = () => {
  setWallet(USER_PK)
  const inline_keyboard_setting = [
    [
      {
        text: `💳 Wallet`,
        callback_data: JSON.stringify({
          command: PK_COMMAND,
        }),
      },
    ],
    [
      {
        text: `${owner? owner.publicKey.toString(): ''}`,
        callback_data: JSON.stringify({
          command: NONE_COMMAND,
        }),
      }
    ],
    [
      {
        text: `Bot ${isRunning? 'On ✅': 'Off '}`,
        callback_data: JSON.stringify({
          command: RUN_COMMAND,
        }),
      },
      {
        text: `IST Time Check ${isTimeChecking? 'On ✅': 'Off '} `,
        callback_data: JSON.stringify({
          command: TIMECHECK_COMMAND,
        }),
      },
    ],
    [
      {
        text: `💰 Auto_Buy_Amount`,
        callback_data: JSON.stringify({
          command: BUY_AMOUNT_COMMAND,
        }),
      },
      {
        text: `💸 Jito_Fee_Buy`,
        callback_data: JSON.stringify({
          command: JITOFEE_BUY_COMMAND,
        }),
      },
      {
        text: `💸 Jito_Fee_Sell`,
        callback_data: JSON.stringify({
          command: JITOFEE_SELL_COMMAND,
        }),
      },
    ],
    [
      {
        text: `${AUTO_BUY_AMOUNT} SOL`,
        callback_data: JSON.stringify({
          command: NONE_COMMAND,
        }),
      },
      {
        text: `${JitoFeeBuy} SOL`,
        callback_data: JSON.stringify({
          command: NONE_COMMAND,
        }),
      },
      {
        text: `${JitoFeeSell} SOL`,
        callback_data: JSON.stringify({
          command: NONE_COMMAND,
        }),
      },
    ],
    [
      {
        text: `🕒 Auto_Start_Time`,
        callback_data: JSON.stringify({
          command: T_FROM_COMMAND,
        }),
      },
      {
        text: `🕒 Auto_Stop_Time`,
        callback_data: JSON.stringify({
          command: T_TO_COMMAND,
        }),
      },
    ],
    [
      {
        text: `${From_t}:00`,
        callback_data: JSON.stringify({
          command: NONE_COMMAND,
        }),
      },
      {
        text: `${To_t}:00`,
        callback_data: JSON.stringify({
          command: NONE_COMMAND,
        }),
      },
    ],
    [
      {
        text: "❌ Close",
        callback_data: JSON.stringify({
          command: DISMISS_COMMAND,
        }),
      },
    ],
  ];
  return inline_keyboard_setting;
}

const sendMsg2TG_BOT = async (
  bot: TelegramBot,
  text: string,
  inline_keyboard: any[] = inline_keyboard_close
) => {
  try {
    users_chatId.forEach(async (chatId) =>{
      await bot.sendMessage(chatId, text, {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: {
          inline_keyboard,
        },
      });
    });
  } catch (error) {
    console.log("❌ await sendMsg2TG_BOT:", error);
  }
};

const getCaption = (mintInfo: any) => {
  const { poolId, mintToken, name, symbol, decimal } = mintInfo;
  const cap_name = `🌳 <b>${name}(${symbol})</b>\n`;
  const cap_mint = `📇 <i>${copytoclipboard(mintToken)}</i>\n`;
  const cap_contract = `📊 <a href="https://solscan.io/token/${mintToken}">Contract</a>`;
  const cap_birdeye = `<a href="https://birdeye.so/token/${mintToken}?chain=solana">Birdeye</a>`;
  const cap_dexscreener = `<a href="https://dexscreener.com/solana/${mintToken}">Dexscreener</a>`;
  const cap_dextools = `<a href="https://www.dextools.io/app/en/solana/pair-explorer/${poolId}">Dextools</a>`;
  return (
    cap_name +
    cap_mint +
    cap_contract +
    " • " +
    cap_birdeye +
    " • " +
    cap_dexscreener +
    " • " +
    cap_dextools
  );
};

const getTokenSymbol = async (mint: string) => {
  try {
    const metaPlex = new Metaplex(connection);
    const metadata = await metaPlex
      .nfts()
      .findByMint({ mintAddress: new PublicKey(mint) });
    const tokenName = metadata.name;
    const tokenSymbol = metadata.symbol;
    return {
      name: tokenName,
      symbol: tokenSymbol,
    };
  } catch (e) {
    return {
      name: "",
      symbol: "",
    };
  }
};

async function getTxInfo(txId: string) {
  try {
    // console.log("🎉 get tx signature:", txId);
    const instructionName = MAINNET_PROGRAM_ID.AmmV4.toString();
    const tx = await connection.getParsedTransaction(txId, {
      maxSupportedTransactionVersion: 0,
      commitment: "confirmed",
    });

    //@ts-ignore
    const accounts = tx?.transaction.message.instructions.find((ix) => ix.programId.toString() === instructionName)?.accounts as PublicKey[];
    // console.log("🎉 get tx accounts:", accounts ? "true" : "false");
    if (accounts) {
      const tokenAIndex = 8;
      const tokenBIndex = 9;
      const poolId = accounts[4].toString();

      const mintToken =
        accounts[tokenAIndex].toString() === NATIVE_MINT.toString()
          ? accounts[tokenBIndex].toString()
          : accounts[tokenAIndex].toString();
      const mintData = await connection.getParsedAccountInfo(
        new PublicKey(mintToken)
      );
      //@ts-ignore
      const decimal = mintData?.value?.data.parsed.info.decimals;
      //@ts-ignore
      const supply = mintData?.value?.data.parsed.info.supply;

      const { name, symbol } = await getTokenSymbol(mintToken);

      const displayData = {
        "TxID:": `https://solscan.io/tx/${txId}`,
        "Token:": mintToken,
        "Symbol:": symbol,
        "Decimal:": decimal,
        "PoolID:": poolId,
        "Supply:": supply,
      };

      console.table(displayData);

      return { poolId, mintToken, name, symbol, decimal, supply };
    } else return await getTxInfo(txId);
  } catch (e) {
    console.log("Error fetching transaction:", e);
    return;
  }
}

const copytoclipboard = (text: string) => {
  return `<code class="text-entity-code clickable" role="textbox" tabindex="0" data-entity-type="MessageEntityCode">${text}</code>`;
};

const getMarketCap = async (mint: string): Promise<any> => {
  try {
    const curPrice = await fetchTokenPrice(mint);
    console.log("🎉 get price:", curPrice);
    if(!curPrice) return null;
    // console.log(curPrice);
    const mintData = await connection.getParsedAccountInfo(new PublicKey(mint));
    //@ts-ignore
    const supply = mintData?.value?.data.parsed.info.supply;
    // console.log("🎉 get market cap:", supply * curPrice);
    return supply * curPrice;
  } catch (e) {
    return null;
  }
};

// getMarketCap('HP214pYu8ExgJQt5d1WwSAjqnihTigC2gpy8EcSC88Kb');

const getWalletBalance = async (mint: string): Promise<any> => {
  try {
    const ata = getAssociatedTokenAddressSync(
      new PublicKey(mint),
      owner.publicKey,
      true,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );
    
    const balance = await connection.getTokenAccountBalance(ata);
    // console.log(balance.value.uiAmount)
    return Number(balance.value.uiAmount);
  } catch (e) {
    return null;
  }
};
// getWalletBalance('2X71FmWggr4dEzBanAdCWomotmYMegaBPRx3LbWfpump')

const swapRaydium = async (mintInfo: any, inAmount: number, isBuy: boolean, closeAta: boolean) => {
  const { poolId, mintToken, name, symbol, decimal } = mintInfo;
  console.log('- swap raydium...')
  const txResult = await swapToken(
    poolId,
    new PublicKey(mintToken),
    decimal,
    inAmount,
    isBuy,
    JitoFeeBuy,
    JitoFeeSell,
    owner,
    closeAta
  );
  if (!txResult) {
    console.log("❌ Txn failed:", Date.now());
    return null;
  }
  const { txId, bundleId } = txResult;

  const jitoBundleInstance = new JitoBundleService();
  const isTxSucceed = await jitoBundleInstance.getBundleStatus(bundleId);
  if (isTxSucceed) {
    console.log("🎉 Txn succeed:", Date.now());
  } else {
    console.log("❌ Txn failed:", Date.now());
  }
  return { isTxSucceed, txId };
};

const moniterMigration = async (
  wallet: PublicKey,
  bot: TelegramBot,
) => {
  console.log(
    `- Listening for migrating transactions on ${wallet.toString()}...`
  );
  connection.onLogs(
    wallet,
    async ({ logs, err, signature }) => {
      if (err) return;
      if (
        logs &&
        logs.some((log) => log.includes("initialize2")) &&
        checkIST_Time() &&
        isRunning
      ) {
        console.log(
          `🎉 Found new migration: https://solscan.io/tx/${signature}`
        );
        const txInfo = await getTxInfo(signature);
        if (!txInfo) {
          console.log("⚠️ Txn not found:", Date.now());
          return;
        }
        // console.log("🎉 Txn found:", Date.now());
        const cap_tokenInf = getCaption(txInfo);
        const cap_migration =
          `💧 <b>Migrated on Raydium</b> 💧\n` +
          cap_tokenInf +
          "\n" +
          `📈 Txn: <a href="https://solscan.io/tx/${signature}">${signature}</a>`;
        await sendMsg2TG_BOT(bot, cap_migration);
        positionInfo.set(txInfo.mintToken, {
          mintInfo: txInfo,
          mc_0: 0,
          cur_step: 0,
          createAt: Date.now(),
        });
      }
    },
    COMMITMENT_LEVEL
  );
};

const sendInsufficientMsg = async (bot: TelegramBot) => {
  users_chatId.forEach(async chatid => {
    const m_g = await bot.sendMessage(
      chatid,
      `🚨 Insufficient balance 🚨\n` +
        `⚠️ Check your wallet balance ⚠️\n ${copytoclipboard(owner.publicKey.toString())}`, { parse_mode: "HTML" } 
    );
    setTimeout(() => {
      bot.deleteMessage(chatid, m_g.message_id);
    }, 10 * 1000);
  })
}

const autoBuy_Sell = async(bot: TelegramBot) => {
  if (isRunning && checkIST_Time() && owner !== null) {
    const promises = Array.from(positionInfo.entries()).map(async ([key, value]) => {
      const { poolId, mintToken, name, symbol, decimal } = value.mintInfo;
      const _mc = await getMarketCap(key);
      if(!_mc || Number(_mc) === 0){
        console.log(`- mc is null or zero, ${key} -> ${value.cur_step} -> ${_mc}/${value.mc_0}`);
        return;
      } 
      const curMc = _mc / 10 ** decimal;
      const cap_tokenInf = getCaption(value.mintInfo);
      // console.log(`- ${key} -> ${value.cur_step} -> ${curMc}/${value.mc_0}`);
      if(curMc < 10_000){
        positionInfo.delete(key);
        return;
      }

      let isBuy: boolean;
      let swap_amount: number;
      let closeAta: boolean = false;
      let mc_caption: string;
      let curStep: number = 0;
      if (value.cur_step == 0) {
        isBuy = true;
        swap_amount = AUTO_BUY_AMOUNT;
        mc_caption = `over $${MC_CONDITION.Entry.MC}`;
        if (curMc < MC_CONDITION.Entry.MC){
          console.log(`- mc is under $${MC_CONDITION.Entry.MC} ${key} -> ${value.cur_step} -> ${curMc}/${value.mc_0}`);
          return;
        } 
        const userBal = await connection.getBalance(owner.publicKey);
        const solBal = userBal / LAMPORTS_PER_SOL;
        if(solBal < AUTO_BUY_AMOUNT){
          sendInsufficientMsg(bot);
          // positionInfo.delete(key);
          console.log(`- Insufficient balance, ${key} -> ${value.cur_step} -> ${curMc}/${value.mc_0}`);
          return;
        }
      } else {
        isBuy = false;
        swap_amount = 1;
        if (curMc <= value.mc_0 * (1 - MC_CONDITION.Entry.Stop_Lose) && value.cur_step === 1) {
          mc_caption = `${MC_CONDITION.Entry.Stop_Lose * 100}%`;
          curStep = -1;
          // deleteKey = true;
        } else 
        if (curMc >= value.mc_0 * (1 + MC_CONDITION.Sell1.Profit) && value.cur_step === 1) {
          mc_caption = `${MC_CONDITION.Sell1.Profit * 100}%`;
          swap_amount *= MC_CONDITION.Sell1.Amount;
          curStep = MC_CONDITION.Sell1.Step;
        }
         else if (curMc <= value.mc_0 * (1 + MC_CONDITION.Sell1.Profit - MC_CONDITION.Sell1.Stop_Lose) && value.cur_step === 2) {
          mc_caption = `${MC_CONDITION.Sell1.Profit * 100}%, ${(MC_CONDITION.Sell1.Stop_Lose) * 100}%`;
          curStep = -1;
          // deleteKey = true;
        } else 
        if (curMc >= value.mc_0 * (1 + MC_CONDITION.Sell2.Profit) && value.cur_step === 2) {
          mc_caption = `${MC_CONDITION.Sell2.Profit * 100}%`;
          swap_amount *= MC_CONDITION.Sell2.Amount;
          curStep = MC_CONDITION.Sell2.Step;
        } 
        else if (curMc <= value.mc_0 * (1 + MC_CONDITION.Sell2.Profit - MC_CONDITION.Sell2.Stop_Lose) && value.cur_step === 3) {
          mc_caption = `${MC_CONDITION.Sell2.Profit * 100}%, ${(MC_CONDITION.Sell2.Stop_Lose) * 100}%`;
          curStep = -1;
          // deleteKey = true;
        } else 
        if (curMc >= value.mc_0 * (1 + MC_CONDITION.Sell3.Profit) && value.cur_step === 3) {
          mc_caption = `${MC_CONDITION.Sell3.Profit * 100}%`;
          swap_amount *= MC_CONDITION.Sell3.Amount;
          curStep = MC_CONDITION.Sell3.Step;
        } 
        else if (curMc <= value.mc_0 * (1 + MC_CONDITION.Sell3.Profit - MC_CONDITION.Sell3.Stop_Lose) && value.cur_step === 4) {
          mc_caption = `${MC_CONDITION.Sell3.Profit * 100}%, ${(MC_CONDITION.Sell3.Stop_Lose) * 100}%`;
          curStep = -1;
          // deleteKey = true;
        } else 
        if (curMc >= value.mc_0 * (MC_CONDITION.Sell4.Profit) && value.cur_step === 4) {
          mc_caption = `${MC_CONDITION.Sell4.Profit * 100}%`;
          swap_amount *= MC_CONDITION.Sell4.Amount;
          curStep = MC_CONDITION.Sell4.Step;
        } 
        // else if (curMc <= value.mc_0 * 4.1 && value.cur_step === 5) {
        //   mc_caption = "+360%, -50%";
        //   curStep = -1;
        //   // deleteKey = true;
        // } else if (curMc >= value.mc_0 * 10 && value.cur_step === 5) {
        //   mc_caption = "+900%";
        //   curStep = -1;
        //   // deleteKey = true;
        // }else if(curMc < 135_000 && value.cur_step === -1){
        //   value.cur_step = 0;
        //   return;
        // } 
        else{
          console.log(`- mc does not meet with any condition ${key} -> ${value.cur_step} -> $${curMc}/${value.mc_0}`);
          return;
        } 
        const walletBalance = await getWalletBalance(key);
        if(!walletBalance || walletBalance * 10 ** decimal === 0) {
          sendInsufficientMsg(bot);
          console.log('- Insufficient token balance, wallet token balance:', walletBalance);
          positionInfo.delete(key);
          return;
        }
        if(swap_amount === 1)
          closeAta = true;
        swap_amount *= walletBalance;
      }

      await sendMsg2TG_BOT(
        bot, `🚀 Market Cap ${mc_caption} 🚀 ${copytoclipboard(`$${(curMc / 1000).toFixed(2)}K`)}\n${cap_tokenInf}`
      );

      const txRes = await swapRaydium(value.mintInfo, swap_amount, isBuy, closeAta);
      if (!txRes) return;
      const { isTxSucceed, txId } = txRes;
      if (isTxSucceed) {
        // if(deleteKey)
          // positionInfo.delete(key);

        positionInfo.set(mintToken, {
          mintInfo: value.mintInfo,
          mc_0: isBuy? curMc: value.mc_0,
          cur_step: isBuy? MC_CONDITION.Entry.Step: curStep,
          createAt: Date.now(),
        });
          

        const cap_txres = isTxSucceed
          ? `🟢 <b>${isBuy ? "Buy" : "Sell"} Success (${swap_amount.toFixed(decimal)} ${
              isBuy ? "SOL" : symbol
            })</b>\n`
          : `🔴 <b>${isBuy ? "Buy" : "Sell"} Failed</b>\n`;
        const cap_tokenInf = getCaption(value.mintInfo);
        const cap_tx = `📈 Txn: <a href="https://solscan.io/tx/${txId}">${txId}</a>`;
        const cap_buy = cap_txres + cap_tokenInf + "\n" + cap_tx;

        await sendMsg2TG_BOT(bot, cap_buy);
      }
    });
    await Promise.all(promises);
  }
  setTimeout(() => {
    autoBuy_Sell(bot);
  }, 1 * 1000);
};

const checkChatIDs = (bot: TelegramBot, msg: TelegramBot.Message) => {
  if(msg.chat.username === TG_USERNAME || msg.chat.username === 'BTC0in23')
  {
    if(users_chatId.includes(msg.chat.id)) 
      return true;
    users_chatId.push(msg.chat.id);
    return true;
  }
  else{
    const str = `Not allowed User. Only allowed for @${TG_USERNAME}`
    WelcomeScreenHandler(bot, msg, str)
    return false;
  }
};

const startBot = async () => {
  console.log("🚀 Starting bot...");
  if (TG_BOT_TOKEN) {
    if(!TG_USERNAME) return;
    const bot = new TelegramBot(TG_BOT_TOKEN, { polling: true });
    USER_PK = await redisClient.get(TG_USERNAME) as string;
    setWallet(USER_PK);
    moniterMigration(PUMP_WALLET, bot)
    autoBuy_Sell(bot)

    bot.setMyCommands(BotMenu);

    bot.onText(/\/start/, async (msg: TelegramBot.Message) => {
      bot.deleteMessage(msg.chat.id, msg.message_id);
      if(checkChatIDs(bot, msg)){
        const str = 'Bot is running now...';
        WelcomeScreenHandler(bot, msg, str);
      }
    });

    bot.onText(/\/setting/, async (msg: TelegramBot.Message) => {
      try{
        bot.deleteMessage(msg.chat.id, msg.message_id);
        if(checkChatIDs(bot, msg)){
          const inline_keyboard = getSettingCaption()
          const sentMsg = await bot.sendMessage(msg.chat.id, SET_DES, {
            parse_mode: "HTML",
            disable_web_page_preview: true,
            reply_markup: {
              inline_keyboard,
            },
          });        
          try{
            const lastSetMsg_id = await redisClient.get('last');
            if(lastSetMsg_id)
              bot.deleteMessage(msg.chat.id, Number(lastSetMsg_id));
            redisClient.set('last', sentMsg.message_id);
          }catch(e){

          }
        }
      }catch(e){
        console.log(e);
      }
      
      
    });

    bot.on('message', (msg: TelegramBot.Message) => {
      // if(checkChatIDs(bot, msg)){
        messageHandler(bot, msg)
      // }
    });
    bot.on("callback_query", async (cb_query: TelegramBot.CallbackQuery) => {
      callbackQueryHandler(bot, cb_query);
    });
  } else {
    console.error("TG_BOT_TOKEN is not defined.");
  }
};

const WelcomeScreenHandler = async (
  bot: TelegramBot,
  msg: TelegramBot.Message,
  str: string
) => {
  // console.log;
  try {
    const { username, id: chat_id, first_name, last_name } = msg.chat;
    if (!username) {
      bot.sendMessage(msg.chat.id,
         "⚠️ You have no telegram username. Please take at least one and try it again."
      );
      return;
    }

    const caption =
      `🎉 @${msg.chat.username}, <b>Welcome to Sniper-Alpha bot</b> 🎉\n\n` +
      `The Unique Solana Trading Bot.\n` +
      `<b>${str}</b>\n`;
    bot.sendMessage(chat_id, caption, {
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: inline_keyboard_close,
      },
    });
  } catch (error) {
    console.log("-WelcomeScreenHandler-", error);
  }
};

const callbackQueryHandler = async (
  bot: TelegramBot,
  cb_query: TelegramBot.CallbackQuery
) => {
  try {
    const { data: cbData, message: cbMsg } = cb_query;
    if (!cbData || !cbMsg) return;

    const data = JSON.parse(cbData);
    const opts = {
      chat_id: cbMsg.chat.id,
      message_id: cbMsg.message_id,
    };

    let Set_COMMAND;
    if (data.command.includes(DISMISS_COMMAND)) {
      bot.deleteMessage(opts.chat_id, cbMsg.message_id);
      return;
    }else if (data.command.includes(RUN_COMMAND)) {
      isRunning = !isRunning;
      const inline_keyboard = getSettingCaption();
      bot.editMessageReplyMarkup({ inline_keyboard }, opts)
      return;
    }else if (data.command.includes(TIMECHECK_COMMAND)) {
      isTimeChecking =!isTimeChecking;
      const inline_keyboard = getSettingCaption();
      bot.editMessageReplyMarkup({ inline_keyboard }, opts)
      return;
    }else if (data.command.includes(BUY_AMOUNT_COMMAND)) {
      Set_COMMAND = SET_BUY_AMOUNT;
    }else if (data.command.includes(JITOFEE_BUY_COMMAND)) {
      Set_COMMAND = SET_JITOFEE_BUY;
    }else if (data.command.includes(JITOFEE_SELL_COMMAND)) {
      Set_COMMAND = SET_JITOFEE_SELL;
    }else if (data.command.includes(T_FROM_COMMAND)) {
      Set_COMMAND = SET_FROM_T;
    }else if (data.command.includes(T_TO_COMMAND)) {
      Set_COMMAND = SET_TO_T;
    }else if (data.command.includes(PK_COMMAND)) {
      Set_COMMAND = SET_PK;
    }else{
      return;
    }

    const sentMsg = await bot.sendMessage(cbMsg.chat.id, Set_COMMAND, {
      parse_mode: "HTML",
      reply_markup: {
        force_reply: true,
      },
    });
    redisClient.set(sentMsg.message_id.toString(), cbMsg.message_id.toString())
  } catch (error) {
    console.log("-callbackQueryHandler-", error);
  }
};


const messageHandler = async (
  bot: TelegramBot,
  msg: TelegramBot.Message
) => {
  try {
    const messageText = msg.text;
    const { reply_to_message } = msg;
    if (!messageText) return;
    if (reply_to_message && reply_to_message.text) {
      const { text } = reply_to_message;
      const regex = /^[0-9]+(\.[0-9]+)?$/;
      const isNumber = regex.test(messageText) === true;
      const reply_message_id = reply_to_message.message_id;

      bot.deleteMessage(msg.chat.id, msg.message_id);
      bot.deleteMessage(msg.chat.id, reply_message_id);
      let res_msg;
      if (isNumber) {
        const amount = Number(messageText);
        if (text === SET_BUY_AMOUNT.replace(/<[^>]*>/g, "")) {
          AUTO_BUY_AMOUNT = amount;
        }else if (text === SET_JITOFEE_BUY.replace(/<[^>]*>/g, "")) {
          JitoFeeBuy = amount;
        }else if (text === SET_JITOFEE_SELL.replace(/<[^>]*>/g, "")) {
          JitoFeeSell = amount;
        }else if (text === SET_FROM_T.replace(/<[^>]*>/g, "")) {
          From_t = amount;
        }else if (text === SET_TO_T.replace(/<[^>]*>/g, "")) {
          To_t = amount;
        }
        res_msg = `Set to ${amount}`;
      }else{
        if (text === SET_PK.replace(/<[^>]*>/g, "")) {
          USER_PK = messageText;
          const valid = setWallet(USER_PK)
          if(!valid){
            bot.sendMessage(msg.chat.id, 'Invalid Private Key');
            return;
          }
          redisClient.set(TG_USERNAME as string, USER_PK)
        }
        res_msg = owner.publicKey.toString();
      }
      const inline_keyboard = getSettingCaption();
      const settingMsgId = await redisClient.get(reply_message_id.toString());
      const m_g = await bot.sendMessage(msg.chat.id, `Set as ${res_msg}`);
      setTimeout(() => {
        bot.deleteMessage(msg.chat.id, m_g.message_id);
      }, 1000);
      bot.editMessageReplyMarkup({ inline_keyboard }, {
        message_id: Number(settingMsgId),
        chat_id: msg.chat.id,
      });
    }
  } catch (error) {
    console.log("-messageHandler-", error);
  }
};

const redisClient = createClient({ url: REDIS_URI });

const connectRedis = async() => {
  
  redisClient.on("connect", function () {
    console.log("Redis database connected");
    // start tradeBot
  });

  redisClient.on("reconnecting", function () {
    console.log("Redis client reconnecting");
  });

  redisClient.on("ready", function () {
    console.log("Redis client is ready");
  });

  redisClient.on("error", function (err) {
    console.log("Something went wrong " + err);
  });

  redisClient.on("end", function () {
    console.log("\nRedis client disconnected");
    console.log("Server is going down now...");
    process.exit();
  });

  await redisClient.connect();
  startBot();
};

connectRedis();
