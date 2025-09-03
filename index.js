import 'dotenv/config';
import express from 'express';
import {
  Client,
  GatewayIntentBits,
  Partials,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import {
  joinVoiceChannel,
} from '@discordjs/voice';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildBans,
  ],
  partials: [Partials.Channel],
});

const PREFIX = process.env.PREFIX || '.';
const VC_CHANNEL_ID = process.env.VC_CHANNEL_ID;
const LOG_CHANNEL_ID = process.env.LOG_CHANNEL_ID;
const JAIL_ROLE_ID = process.env.JAIL_ROLE_ID;
const STAFF_ROLE_IDS = process.env.STAFF_ROLE_IDS ? process.env.STAFF_ROLE_IDS.split(',') : [];
const ERKEK_ROLE_ID = process.env.ERKEK_ROLE_ID;
const KIZ_ROLE_ID = process.env.KIZ_ROLE_ID;

// -------------------- HTTP Server (Render Keep-Alive) --------------------
const app = express();
const PORT = process.env.PORT || 4000;

app.get('/', (req, res) => res.send('Bot aktif!'));
app.listen(PORT, () => console.log(`HTTP server port ${PORT} üzerinde çalışıyor`));

// -------------------- Bot Hazırlığı --------------------
client.once('ready', async () => {
  console.log(`${client.user.tag} olarak giriş yapıldı!`);

  client.user.setPresence({
    activities: [{ name: 'Alyside17 Developer', type: 5 }],
    status: 'online'
  });

  try {
    const channel = await client.channels.fetch(VC_CHANNEL_ID);
    if (!channel || channel.type !== ChannelType.GuildVoice) {
      console.log('Ses kanalı bulunamadı veya geçersiz.');
    } else {
      joinVoiceChannel({
        channelId: channel.id,
        guildId: channel.guild.id,
        adapterCreator: channel.guild.voiceAdapterCreator,
      });
    }
  } catch (err) {
    console.error('Ses kanalına bağlanırken hata:', err);
  }
});

// -------------------- Ban ve Kick Logları --------------------
client.on('guildBanAdd', async (ban) => {
  const logChannel = await ban.guild.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
  if (!logChannel || logChannel.type !== ChannelType.GuildText) return;

  logChannel.send(
    `🚫 **Ban atıldı:** ${ban.user.tag}\n**Sebep:** ${ban.reason || 'Belirtilmemiş'}`
  );
});

client.on('guildMemberRemove', async (member) => {
  try {
    const fetchedLogs = await member.guild.fetchAuditLogs({
      limit: 1,
      type: 20,
    });
    const kickLog = fetchedLogs.entries.first();

    if (!kickLog) return;

    const { executor, reason, target } = kickLog;
    if (target.id === member.id) {
      const logChannel = await member.guild.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
      if (logChannel && logChannel.type === ChannelType.GuildText) {
        logChannel.send(
          `👢 **Kick atıldı:** ${member.user.tag}\n**Atan:** ${executor.tag}\n**Sebep:** ${reason || 'Belirtilmemiş'}`
        );
      }
    }
  } catch (err) {
    console.error('Kick log alınırken hata:', err);
  }
});

// -------------------- Komutlar --------------------
client.on('messageCreate', async (message) => {
  if (!message.content.startsWith(PREFIX) || message.author.bot) return;

  const args = message.content.slice(PREFIX.length).trim().split(/ +/);
  const command = args.shift().toLowerCase();

  // Yetki kontrolü
  if (['jail', 'ban', 'kick', 'k', 'isim', 'duyuru'].includes(command)) {
    if (!STAFF_ROLE_IDS.some((roleId) => message.member.roles.cache.has(roleId))) {
      return message.reply('Bu komutu kullanmak için yetkiniz yok.');
    }
  }

  // .jail komutu
  if (command === 'jail') {
    const targetArg = args[0];
    if (!targetArg) return message.reply('Bir kullanıcı ID veya mention giriniz.');

    const memberId = targetArg.replace(/[<@!>]/g, '');

    try {
      const member = await message.guild.members.fetch(memberId);
      if (!member) return message.reply('Kullanıcı bulunamadı.');

      const previousRoles = member.roles.cache.map((r) => r.id);
      for (const role of previousRoles) {
        if (role !== message.guild.id) {
          await member.roles.remove(role).catch(() => {});
        }
      }

      const jailRole = message.guild.roles.cache.get(JAIL_ROLE_ID);
      if (!jailRole) return message.reply('Jail rolü bulunamadı.');

      await member.roles.add(jailRole);
      message.reply(`${member.user.tag} jaile atıldı.`);

      const logChannel = await message.guild.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
      if (logChannel && logChannel.type === ChannelType.GuildText) {
        logChannel.send(
          `⛓️ **Jail:** ${member.user.tag} (${member.id})\n**Yetkili:** ${message.author.tag}`
        );
      }
    } catch (err) {
      console.error('Jail komutunda hata:', err);
      message.reply('Jail uygulanırken hata oluştu.');
    }
  }

  // .ban komutu
  if (command === 'ban') {
    const targetArg = args[0];
    if (!targetArg) return message.reply('Bir kullanıcı ID veya mention giriniz.');

    const reason = args.slice(1).join(' ') || 'Belirtilmemiş';
    const memberId = targetArg.replace(/[<@!>]/g, '');

    try {
      const member = await message.guild.members.fetch(memberId);
      if (!member) return message.reply('Kullanıcı bulunamadı.');

      await member.send(`🚫 ${message.guild.name} sunucusundan banlandınız.\n**Sebep:** ${reason}`).catch(() => {});
      await member.ban({ reason });
      message.reply(`${member.user.tag} sunucudan banlandı.`);

      const logChannel = await message.guild.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
      if (logChannel && logChannel.type === ChannelType.GuildText) {
        logChannel.send(
          `🚫 **Ban:** ${member.user.tag} (${member.id})\n**Sebep:** ${reason}\n**Yetkili:** ${message.author.tag}`
        );
      }
    } catch (err) {
      console.error('Ban komutunda hata:', err);
      message.reply('Ban uygulanırken hata oluştu.');
    }
  }

  // .kick komutu
  if (command === 'kick') {
    const targetArg = args[0];
    if (!targetArg) return message.reply('Bir kullanıcı ID veya mention giriniz.');

    const reason = args.slice(1).join(' ') || 'Belirtilmemiş';
    const memberId = targetArg.replace(/[<@!>]/g, '');

    try {
      const member = await message.guild.members.fetch(memberId);
      if (!member) return message.reply('Kullanıcı bulunamadı.');

      await member.send(`👢 ${message.guild.name} sunucusundan atıldınız.\n**Sebep:** ${reason}`).catch(() => {});
      await member.kick(reason);
      message.reply(`${member.user.tag} sunucudan yollandı.`);

      const logChannel = await message.guild.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
      if (logChannel && logChannel.type === ChannelType.GuildText) {
        logChannel.send(
          `👢 **Kick:** ${member.user.tag} (${member.id})\n**Sebep:** ${reason}\n**Yetkili:** ${message.author.tag}`
        );
      }
    } catch (err) {
      console.error('Kick komutunda hata:', err);
      message.reply('Kick uygulanırken hata oluştu.');
    }
  }

  // .duyuru komutu
  if (command === 'duyuru') {
    const duyuruMesaji = args.join(' ');
    if (!duyuruMesaji) return message.reply('Bir duyuru mesajı giriniz.');

    message.reply('📢 Duyuru gönderiliyor, lütfen bekleyin...');

    message.guild.members.fetch().then((members) => {
      members.forEach((member) => {
        if (!member.user.bot) {
          member.send(`📢 **${message.guild.name} Duyurusu:**\n\n${duyuruMesaji}`).catch(() => {});
        }
      });
    });

    const logChannel = await message.guild.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
    if (logChannel && logChannel.type === ChannelType.GuildText) {
      logChannel.send(`📢 **Duyuru yapıldı:** ${message.author.tag}\nMesaj: ${duyuruMesaji}`);
    }
  }

  // .k komutu (kayıt)
  if (command === 'k') {
    const targetArg = args[0];
    const isimArg = args[1];
    const yasArg = args[2];

    if (!targetArg || !isimArg || !yasArg) return message.reply('Doğru kullanım: .k id isim yaş');

    const memberId = targetArg.replace(/[<@!>]/g, '');
    try {
      const member = await message.guild.members.fetch(memberId);
      if (!member) return message.reply('Kullanıcı bulunamadı.');

      await member.setNickname(`${isimArg} | ${yasArg}`).catch(() => {});
      message.reply(`${member.user.tag} kaydı güncellendi. Rol seçimi yapınız.`);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`erkek_${member.id}`)
          .setLabel('Erkek')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`kiz_${member.id}`)
          .setLabel('Kız')
          .setStyle(ButtonStyle.Danger)
      );

      message.channel.send({
        content: `${member.user}, rolünü seçin:`,
        components: [row],
      });
    } catch (err) {
      console.error('Kayıt komutunda hata:', err);
      message.reply('Kayıt sırasında hata oluştu.');
    }
  }

  // .isim komutu (isim düzeltme)
  if (command === 'isim') {
    const targetArg = args[0];
    const isimArg = args[1];
    const yasArg = args[2];

    if (!targetArg || !isimArg || !yasArg) return message.reply('Doğru kullanım: .isim id isim yaş');

    const memberId = targetArg.replace(/[<@!>]/g, '');
    try {
      const member = await message.guild.members.fetch(memberId);
      if (!member) return message.reply('Kullanıcı bulunamadı.');

      await member.setNickname(`${isimArg} | ${yasArg}`).catch(() => {});
      message.reply(`${member.user.tag} ismi güncellendi.`);
    } catch (err) {
      console.error('İsim komutunda hata:', err);
      message.reply('İsim düzeltme sırasında hata oluştu.');
    }
  }
});

// -------------------- Buton Etkileşimleri --------------------
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isButton()) return;

  const [action, memberId] = interaction.customId.split('_');

  try {
    const member = await interaction.guild.members.fetch(memberId);
    if (!member) return interaction.reply({ content: 'Kullanıcı bulunamadı.', ephemeral: true });

    let roleId;
    if (action === 'erkek') roleId = ERKEK_ROLE_ID;
    else if (action === 'kiz') roleId = KIZ_ROLE_ID;

    if (!roleId) return interaction.reply({ content: 'Rol bulunamadı.', ephemeral: true });

    await member.roles.add(roleId);
    interaction.reply({ content: `${member.user.tag} rolü verildi: <@&${roleId}>`, ephemeral: true });
  } catch (err) {
    console.error('Buton etkileşiminde hata:', err);
    interaction.reply({ content: 'Rol verme sırasında hata oluştu.', ephemeral: true });
  }
}); // 👈 burada interactionCreate kapanıyor

// -------------------- Yeni Gelenlere Otomatik Rol --------------------
const AUTO_ROLE_ID = process.env.AUTO_ROLE_ID; // .env dosyana ekle: AUTO_ROLE_ID=rol_id

client.on('guildMemberAdd', async (member) => {
  try {
    if (!AUTO_ROLE_ID) return console.log("AUTO_ROLE_ID tanımlı değil.");
    const role = member.guild.roles.cache.get(AUTO_ROLE_ID);
    if (!role) return console.log("Otomatik rol bulunamadı.");

    await member.roles.add(role);
    console.log(`${member.user.tag} kullanıcısına otomatik rol verildi.`);
  } catch (err) {
    console.error("Otomatik rol verilirken hata:", err);
  }
});

client.login(process.env.TOKEN);