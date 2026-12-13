import { 
  Client,
  GatewayIntentBits, 
  Events, 
  SlashCommandBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
} from 'discord.js';
import { db } from './src/db.js';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import axios from 'axios';
import { DateTime } from 'luxon';
// .env ファイルから環境変数を読み込み
dotenv.config();

const slashCommand = new SlashCommandBuilder()
  .setName('menu')
  .setDescription('メニューを表示します');

const selectMenu = new StringSelectMenuBuilder()
  .setCustomId('menu')
  .setPlaceholder('メニューを選択してください')
  .addOptions([
    {
      label: '映画',
      value: 'movie',
    },
    {
      label: 'サーバー確認',
      value: 'svr',
    },
    {
      label: '日本酒追加',
      value: 'sake',
    }
  ]);

const row = new ActionRowBuilder<StringSelectMenuBuilder>()
  .addComponents(selectMenu);

// Botのクライアントを作成
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

// 起動時の処理
client.once(Events.ClientReady, async (readyClient) => {
  console.log(`${readyClient.user.tag} としてログインしました`);
  // 環境変数からチャンネルIDを取得して起動メッセージを送信
  const channelId = process.env.CHANNEL_ID;
  if (channelId) {
    try {
      const channel = await readyClient.channels.fetch(channelId);
      if (channel && 'send' in channel) {
        channel.send({ components: [row] });
      }
    } catch (error) {
      console.error('起動メッセージの送信に失敗しました:', error);
    }
  } else {
    console.warn('CHANNEL_ID が設定されていないため、起動メッセージは送信されませんでした。');
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  let delayFlg = false;
  if (!interaction.isStringSelectMenu()) return;
  if (interaction.customId === 'menu') {
    const selectedValue = interaction.values[0];
    let content = '';
    switch (selectedValue) {
      case 'movie':
        const movieData = await db.selectFrom('moviedata').selectAll().orderBy('date', 'desc').limit(5).execute();
        content = `【映画】最後に見た5つは\n${movieData.map((movie) => movie.title).join('\n')}`;
        break;
      case 'svr':
        const logPath = process.env.BATCH_LOG_DIR;
        const certLog = logPath + "/cert.log";
        const mydnsLog = logPath + "/notice_mydns.jp";

        let latestCert = null;
        let latestNotice = null;        
        const certStr = fs.readFileSync(certLog, 'utf8');
        //const certMatches = certStr.match(/^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\]/gm);
        const certMatches = certStr.match(/^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\]/gm);
        const lastDate = certMatches?.at(-1)?.slice(1, 20); // "[" を除いて "2026-11-21 23:54:54" を取り出す

        if (lastDate) {
          const dateTime = DateTime.fromFormat(
            lastDate,
            'yyyy-MM-dd HH:mm:ss',
            { zone: 'Asia/Tokyo' }
          );
          if (dateTime.isValid) {
            latestCert = dateTime.toFormat('yyyy/MM/dd');
          }
        }
        const mydnsStr = fs.readFileSync(mydnsLog, 'utf8');
        const mydnsMatches = mydnsStr.match(/(\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2} UTC)/);
        if(mydnsMatches){
          const dateTime = DateTime.fromFormat(
            mydnsMatches[0],
            'yyyy/MM/dd HH:mm:ss z'
          );
          latestNotice = dateTime.toFormat('yyyy/MM/dd') ?? mydnsMatches[0];
        }
        console.log(lastDate, latestCert);
        content = `【サーバー確認】\ncertbot最新：${latestCert}\nmydns最新：${latestNotice}`;
        break;
      
      case 'sake':
        content = process.env.SAKE_EXT_URL ?? 'SAKE_EXT_URL が設定されていません。';
        break;
      default:
        content = '情報を取得中です...';
        break;
    }
    if (!delayFlg) {
      await interaction.reply({ 
        content: content,
        components: [row],
      });
    } else {
      // 重いときはeditReply
      await interaction.editReply({
        content: content,
        components: [row]
      });
    }
  }
});

// メッセージを受け取った時の処理
client.on(Events.MessageCreate, async (message) => {
  // Bot自身の発言は無視する
  if (message.author.bot) return;

  switch (message.content) {
    case 'こんにちは':
      await message.channel.send('こんにちは！');
      break;
    case 'menu':
    case 'メニュー':
      message.channel.send({ components: [row] });
      break;
    default:
      break;
  }
});

// 環境変数からトークンを取得してログイン
const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('エラー: 環境変数 BOT_TOKEN が設定されていません。.env ファイルを確認してください。');
  process.exit(1);
}

client.login(token);
