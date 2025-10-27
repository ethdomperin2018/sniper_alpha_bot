import {
  jsonInfo2PoolKeys,
  Liquidity,
  LiquidityPoolKeys,
  Percent,
  Token,
  TOKEN_PROGRAM_ID,
  TokenAmount,
} from "@raydium-io/raydium-sdk";
import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  Transaction,
  VersionedTransaction,
  Keypair,
} from "@solana/web3.js";
import {
  createCloseAccountInstruction,
  getAssociatedTokenAddressSync,
  NATIVE_MINT,
} from "@solana/spl-token";
import bs58 from "bs58";
import { default as BN, min } from "bn.js";
import { JitoBundleService, tipAccounts } from "../jito.bundle";
import { formatAmmKeysById } from "./formatAmmKeysById";
import { CLOSE_WSOL, connection, CU, GasFee } from "../config";
import { getWalletTokenAccount, sleepTime } from "../utils";


export const swapToken = async (
  poolId: string,
  mint: PublicKey,
  decimal: number,
  amount: number,
  isBuy: boolean,
  jitoBuyFee: number, 
  jitoSellFee: number,
  owner: Keypair,
  closeATA: boolean = false,
): Promise<any> => {
  try {
    console.log('starting swap', poolId, mint, decimal, amount, isBuy, jitoBuyFee, jitoSellFee, owner)
    // -------- pre-action: get pool info --------
    const targetPoolInfo = await formatAmmKeysById(poolId);
    if (!targetPoolInfo) {
      console.log("⚠️ cannot find the target pool", Date.now());
      await sleepTime(100);
      return await swapToken(poolId, mint, decimal, amount, isBuy, jitoBuyFee, jitoSellFee, owner);;
    }

    const WSOL_TOKEN = new Token(TOKEN_PROGRAM_ID, NATIVE_MINT, 9, 'WSOL', 'WSOL')
    const MINT_TOKEN = new Token(TOKEN_PROGRAM_ID, mint, decimal);
    const inputToken = isBuy ? WSOL_TOKEN : MINT_TOKEN;
    const outputToken = isBuy ? MINT_TOKEN : WSOL_TOKEN;
    const inDecimal = isBuy ? 9 : decimal;
    const inAmount = Number((amount * 10 ** inDecimal).toFixed(0));
    const slippage = new Percent(100, 100);
    const inputTokenAmount = new TokenAmount(inputToken, inAmount)
    const walletTokenAccounts = await getWalletTokenAccount(connection, owner.publicKey)

    // console.log("✨ Got pool info", Date.now());
    const poolKeys = jsonInfo2PoolKeys(targetPoolInfo) as LiquidityPoolKeys;
    console.log("✨ Got poolKeys", Date.now());
    // -------- step 2: create instructions by SDK function --------
    const { amountOut, minAmountOut } = Liquidity.computeAmountOut({
      poolKeys: poolKeys,
      poolInfo: await Liquidity.fetchInfo({ connection, poolKeys }),
      amountIn: inputTokenAmount,
      currencyOut: outputToken,
      slippage
    })
  
    // -------- step 2: create instructions by SDK function --------
    const { innerTransactions } = await Liquidity.makeSwapInstructionSimple({
      connection,
      poolKeys,
      userKeys: {
        tokenAccounts: walletTokenAccounts,
        owner: owner.publicKey,
      },
      amountIn: inputTokenAmount,
      amountOut: minAmountOut,
      fixedSide: 'in',
      makeTxVersion: 0,
    })

    // console.log("✨ Made innerTransaction", Date.now());
    const JitoFee = isBuy ? jitoBuyFee : jitoSellFee;
    const jitoFeeValueWei = BigInt((JitoFee * 10 ** 9).toFixed());

    const ins_array: TransactionInstruction[] = innerTransactions.flatMap(tx => tx.instructions)
    if(closeATA){
      const ata = getAssociatedTokenAddressSync(mint, owner.publicKey);
      const closeIs = createCloseAccountInstruction(ata, CLOSE_WSOL, owner.publicKey);
      ins_array.push(closeIs);
    }
    ins_array.push(SystemProgram.transfer({
      fromPubkey: owner.publicKey,
      toPubkey: new PublicKey(tipAccounts[0]),
      lamports: jitoFeeValueWei,
    }))
    const { blockhash } = await connection.getLatestBlockhash();
    const messageV0 = new TransactionMessage({
      payerKey: owner.publicKey,
      recentBlockhash: blockhash,
      instructions: ins_array
    }).compileToV0Message();

    const transaction = new VersionedTransaction(messageV0);
    transaction.sign([owner]);
    const txId = getSignature(transaction);
    // We first simulate whether the transaction would be successful
    const { value: simulatedTransactionResponse } =
      await connection.simulateTransaction(transaction, {
        replaceRecentBlockhash: true,
        commitment: "processed",
      });
    const { err, logs } = simulatedTransactionResponse;
    
    if (err) {
      console.error("Simulation Error:");
      console.error({ err, logs });
      return;
    }
    console.log("🚀 Simulate Success!", Date.now());

    const rawTransaction = transaction.serialize();
    const jitoBundleInstance = new JitoBundleService();
    const bundleId = await jitoBundleInstance.sendBundle(rawTransaction);
    if (!bundleId) return;
    console.log(`✨ BundleID: ${bundleId} Signature: https://solscan.io/tx/${txId}`);

    return { txId, bundleId, poolKeys };
  } catch (e) {
    // console.log(`Faild swap token ${mint.toString()}`, e);
    await sleepTime(100);
    return await swapToken(poolId, mint, decimal, amount, isBuy, jitoBuyFee, jitoSellFee, owner);
    // return null
  }
};

export const calculateMicroLamports = (gasvalue: number, cu: number) => {
  const microlamports = ((gasvalue - 0.000005) * (10 ** 15 / cu)).toFixed(0);
  return Number(microlamports);
};

function getSignature(transaction: Transaction | VersionedTransaction): string {
  const signature =
    "signature" in transaction
      ? transaction.signature
      : transaction.signatures[0];
  if (!signature) {
    throw new Error(
      "Missing transaction signature, the transaction was not signed by the fee payer"
    );
  }
  return bs58.encode(signature);
}

// const wallet = Keypair.fromSecretKey(Buffer.from(bs58.decode('')))
// swapToken('Bw6pvJtJBuszVXpjWsbFUEXqMBy1g8upRMSuTq8t17zg', new PublicKey('DNGb5ie55eFnYKqW198v5CizwLvvc5NwGBQZcrbKpump'), 6, 0.00001, true, 0.001, 0.001, wallet)