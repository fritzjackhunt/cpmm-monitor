import { Connection, PublicKey } from '@solana/web3.js';
import axios from 'axios';
import chalk from 'chalk';

// Constants (replace with your own values)
const SOLANA_RPC_URL = 'https://api.mainnet-beta.solana.com'; // Public Solana RPC
const RAYDIUM_CPMM_PROGRAM_ID = new PublicKey('CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C'); // Raydium CPMM Program ID
const TELEGRAM_BOT_TOKEN = '7077890021:AAG-rsFpkYQb8KnKjE6zUspHP6mhFI_sUvM'; // Your Telegram bot token
const TELEGRAM_CHAT_ID = '5181134931'; // Your Telegram chat ID
const MIN_LIQUIDITY_THRESHOLD = 50; // Minimum SOL liquidity to consider

// Initialize Solana connection
const solanaConnection = new Connection(SOLANA_RPC_URL, 'confirmed');

// Set to track processed signatures and avoid duplicates
const processedSignatures = new Set();

// Send message to Telegram
async function sendMessageToTelegram(message) {
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  const payload = {
    chat_id: TELEGRAM_CHAT_ID,
    text: message,
    parse_mode: 'Markdown',
  };

  try {
    await axios.post(url, payload);
    console.log(chalk.green('Telegram message sent successfully'));
  } catch (error) {
    console.error(chalk.red(`Telegram error: ${error.message}`));
  }
}

// Generate URLs for token exploration
function generateExplorerUrl(mint) {
  return `https://dexscreener.com/solana/${mint}`;
}

function generateRugcheckUrl(mint) {
  return `https://rugcheck.xyz/tokens/${mint}`;
}

// Monitor new CPMM token pools
async function monitorNewTokens() {
  console.log(chalk.green('Starting to monitor new Solana CPMM tokens...'));

  try {
    solanaConnection.onLogs(
      RAYDIUM_CPMM_PROGRAM_ID, // Filter by CPMM program ID
      async ({ signature, err }) => {
        if (err) {
          console.error(chalk.red(`Log error: ${err}`));
          return;
        }

        // Skip if already processed
        if (processedSignatures.has(signature)) {
          console.log(chalk.gray(`Skipping duplicate signature: ${signature}`));
          return;
        }

        console.log(chalk.bgGreen(`New CPMM signature detected: ${signature}`));
        processedSignatures.add(signature);

        try {
          // Fetch transaction details
          const tx = await solanaConnection.getParsedTransaction(signature, {
            maxSupportedTransactionVersion: 0,
            commitment: 'confirmed',
          });

          if (!tx || tx.meta?.err) {
            console.log(chalk.yellow(`Transaction failed or not found: ${signature}`));
            return;
          }

          // Extract token balances from postTokenBalances
          const postTokenBalances = tx.meta.postTokenBalances || [];
          const lpOwner = 'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL'; // Raydium LP owner
          const solMint = 'So11111111111111111111111111111111111111112'; // Wrapped SOL

          const baseToken = postTokenBalances.find(
            (b) => b.owner === lpOwner && b.mint !== solMint
          );
          const quoteToken = postTokenBalances.find(
            (b) => b.owner === lpOwner && b.mint === solMint
          );

          if (!baseToken || !quoteToken) {
            console.log(chalk.yellow(`No valid base/quote pair found in: ${signature}`));
            return;
          }

          const baseMint = baseToken.mint;
          const quoteLiquidity = quoteToken.uiTokenAmount.uiAmount;

          // Filter by minimum liquidity threshold
          if (quoteLiquidity < MIN_LIQUIDITY_THRESHOLD) {
            console.log(chalk.yellow(`Liquidity too low (${quoteLiquidity} SOL) for: ${baseMint}`));
            return;
          }

          // Generate URLs
          const explorerUrl = generateExplorerUrl(baseMint);
          const rugcheckUrl = generateRugcheckUrl(baseMint);

          // Log details
          console.log(chalk.bgYellow(`New Token Mint: ${baseMint}`));
          console.log(chalk.bgBlue(`Explorer: ${explorerUrl}`));
          console.log(chalk.bgRed(`Rugcheck: ${rugcheckUrl}`));
          console.log(chalk.bgWhite(`SOL Liquidity: ${quoteLiquidity}`));

          // Send Telegram notification
          const message = `New CPMM Token Detected!\nMint: ${baseMint}\nExplorer: ${explorerUrl}\nRugcheck: ${rugcheckUrl}\nLiquidity: ${quoteLiquidity} SOL`;
          await sendMessageToTelegram(message);

        } catch (error) {
          console.error(chalk.red(`Error processing signature ${signature}: ${error.message}`));
        }
      },
      'confirmed'
    );
  } catch (error) {
    console.error(chalk.red(`Monitor setup error: ${error.message}`));
  }
}

// Start monitoring
monitorNewTokens();