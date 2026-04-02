import { rayFee, solanaConnection } from './constants';
import chalk from 'chalk';
import { Connection, PublicKey } from '@solana/web3.js';
import axios from 'axios';

// Your Telegram bot token and chat ID
const TELEGRAM_BOT_TOKEN = '7077890021:AAG-rsFpkYQb8KnKjE6zUspHP6mhFI_sUvM';
const TELEGRAM_CHAT_ID = '5181134931';

async function sendMessageToTelegram(message) {
    const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
    const payload = {
        chat_id: TELEGRAM_CHAT_ID,
        text: message,
        parse_mode: 'Markdown',
    };

    try {
        await axios.post(url, payload);
        console.log(chalk.green('Message sent to Telegram successfully.'));
    } catch (error) {
        console.error('Error sending message to Telegram:', error.message);
    }
}

function generateExplorerUrl(mint) {
    return `https://dexscreener.com/solana/${mint}`;
}

function generateRugcheck(mint) {
    return `https://rugcheck.xyz/tokens/${mint}`;
}


async function monitorNewTokens(connection:Connection) {
    console.log(chalk.green(`Monitoring new Solana tokens...`));

    try {
        connection.onLogs(
            rayFee,
            async ({ err, signature }) => {
                try {
                    if (err) {
                        console.error(`Connection contains error: ${JSON.stringify(err, null, 2)}`);
                        return;
                    }

                    console.log(chalk.bgGreen(`Found new token signature: ${signature}`));

                    let signer = '';
                    let baseAddress = '';
                    let baseDecimals = 0;
                    let baseLpAmount = 0;
                    let quoteAddress = '';
                    let quoteDecimals = 0;
                    let quoteLpAmount = 0;

                    const parsedTransaction = await connection.getParsedTransaction(
                        signature,
                        {
                            maxSupportedTransactionVersion: 0,
                            commitment: 'confirmed',
                        }
                    );

                    if (parsedTransaction && parsedTransaction?.meta.err == null) {
                        console.log("Successfully parsed transaction");
                        const postTokenBalances = parsedTransaction?.meta.postTokenBalances;

                        const baseInfo = postTokenBalances?.find(
                            (balance) =>
                              balance.owner ===
                                'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL' &&
                              balance.mint !== 'So11111111111111111111111111111111111111112'
                        );
              
                        if (baseInfo) {
                            baseAddress = baseInfo.mint;
                            baseDecimals = baseInfo.uiTokenAmount.decimals;
                            baseLpAmount = baseInfo.uiTokenAmount.uiAmount;
                        }
              
                        const quoteInfo = postTokenBalances.find(
                        (balance) =>
                            balance.owner ==
                            'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL' &&
                            balance.mint == 'So11111111111111111111111111111111111111112'
                        );
              
                        if (quoteInfo) {
                            quoteAddress = quoteInfo.mint;
                            quoteDecimals = quoteInfo.uiTokenAmount.decimals;
                            quoteLpAmount = quoteInfo.uiTokenAmount.uiAmount;
                        }
                        

                        const transactionHash = signature;

                        console.log(chalk.bgWhite('Post Token Balances' + postTokenBalances));

                       

                        const url = 'https://api.mainnet-beta.solana.com';

                        const payload = {
                            jsonrpc: '2.0',
                            id: 1,
                            method: 'getTransaction',
                            params: [
                                transactionHash,
                                {
                                    encoding: 'jsonParsed',
                                    maxSupportedTransactionVersion: 0
                                }
                            ]
                        };

                        axios.post(url, payload)
                            .then(async response => {
                                if (response.data.result) {
                                    const preTokenBalances = response.data.result.meta.preTokenBalances;

                                    const mintAddresses = preTokenBalances
                                        .map(balance => balance.mint)
                                        .filter(mint => mint && mint !== 'So11111111111111111111111111111111111111112');

                                    if (mintAddresses.length > 0 && quoteLpAmount > 50) {
                                        for (const mint of mintAddresses) {
                                            //Console Log Outputs code here
                                            const explorerUrl = generateExplorerUrl(mint);
                                            const rugcheckUrl = generateRugcheck(mint);
                                            console.log(chalk.bgYellow(`Mint Addresses: ${mint}`));
                                            console.log(chalk.bgBlue(`Explorer URL: ${explorerUrl}`));
                                            console.log(chalk.bgRed(`Rugcheck URL: ${rugcheckUrl}`));
                                            console.log(chalk.bgWhite('Base LP Amount ' + baseLpAmount));

                                            console.log(chalk.bgWhite('Quote LP Amount ' + quoteLpAmount));


                                            // Send message to Telegram with the explorer URL and token name
                                            const message = `New Token Found!\n $Mint Address: ${mint}\nExplorer URL: ${explorerUrl}\nRugcheck URL: ${rugcheckUrl}`;
                                            await sendMessageToTelegram(message); // Ensure we wait for the message to send
                                        }
                                    } else {
                                        console.log('No mint addresses found in preTokenBalances.');
                                    }
                                } else {
                                    console.log('Transaction not found or has no result.');
                                }
                            })
                            .catch(error => {
                                console.error('Error:', error.response ? error.response.data : error.message);
                            });
                    }
                } catch (error) {
                    console.log(error);
                }
            }
        );
    } catch (error) {
        const errorMessage = `Error occurred in new Sol LP monitor: ${JSON.stringify(error, null, 2)}`;
        console.log(chalk.red(errorMessage));
    }
}

monitorNewTokens(solanaConnection);