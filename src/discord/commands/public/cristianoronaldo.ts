import { Command } from "#base";
import { settings } from "#settings";
import { gemini } from "#tools";
import { createEmbed } from "@magicyan/discord";
import { ApplicationCommandOptionType, ApplicationCommandType, AttachmentBuilder, TextChannel } from "discord.js";
import { promptCR7 } from "#tools";

new Command({
    name: "cris",
    description: "send a question to Cristiano Ronaldo",
    type: ApplicationCommandType.ChatInput,
    dmPermission: false,
    options: [
        {
            name: "question",
            description: "The question you want to ask Cristiano Ronaldo",
            type: ApplicationCommandOptionType.String,
            required: true,
        }
    ],
    async run(interaction) {
        const { options, user, channel } = interaction;
        await interaction.deferReply();
        const userQuestion = options.getString("question", true);
        
        // Retrieve previous CR7 message context in the channel
        let contextMessages = "";
        if (channel instanceof TextChannel) {
            try {
                // Fetch the last 10 messages from the channel
                const messages = await channel.messages.fetch({ limit: 10 });
                
                // Filter only bot messages that are CR7 responses
                const cr7Messages = messages.filter(msg => 
                    msg.author.id === interaction.client.user?.id && 
                    msg.embeds.length > 0 && 
                    msg.embeds[0].author?.name === "Cristiano Ronaldo"
                );
                
                // Build context with the latest interactions
                if (cr7Messages.size > 0) {
                    contextMessages = "\n\nLatest interactions in the channel (use for context):\n";
                    
                    cr7Messages.forEach(msg => {
                        const embed = msg.embeds[0];
                        // Try to extract the previous question from the embed
                        const description = embed.description || "";
                        const questionMatch = description.match(/\*\*([^*]+) asked:\*\* "([^"]+)"/);
                        
                        if (questionMatch) {
                            const [, prevUser, prevQuestion] = questionMatch;
                            contextMessages += `${prevUser} asked: "${prevQuestion}"\n`;
                            
                            // Remove the question from the description to get only the answer
                            const answer = description.replace(questionMatch[0], "").trim();
                            contextMessages += `Their answer: ${answer.substring(0, 200)}${answer.length > 200 ? "..." : ""}\n\n`;
                        }
                    });
                }
            } catch (error) {
                console.error("Error fetching previous messages:", error);
            }
        }
        
        // Use promptCR7 function passing the question, username, and context
       const promptText = await promptCR7(userQuestion + contextMessages, user.username);
        const { response } = await gemini.text.generateContent(promptText);
    
    
        const result = gemini.getText(response);
        if (!result.success || !result.text) {
          const embed = createEmbed({
            color: settings.colors.danger,
            description: "Sorry, I couldn't process your question. Please try again later.",
          });
            await interaction.editReply({ embeds: [embed] });
            return;
        }
        
        const maxLength = 3000;
        const texts: string[] = [];
        for (let i = 0; i < result.text.length; i += maxLength) {
            texts.push(result.text.slice(i, i + maxLength));
        }
        
        // Add CR7 avatar and name to the embed, including the user's question
        const embed = createEmbed({
            color: settings.colors.success,
            author: {
                name: "Cristiano Ronaldo",
            },
            thumbnail: {
                url: "attachment://cr7.jpg"
            },
            // Show the user's question in bold and then the answer
            description: `**${user.username} asked:** "${userQuestion}"\n\n${texts.shift()}`,
            footer: {
                text: `Responding to ${user.username}`
            }
        });
        
        const attachment = new AttachmentBuilder("./assets/images/cr7.jpg", { name: "cr7.jpg" });
        await interaction.editReply({ embeds: [embed], files: [attachment] });
        
        if(texts.length < 1) return;
        
        while(texts.length >= 1){
            const embed = createEmbed({
                color: settings.colors.primary,
                description: texts.shift(),
                author: {
                    name: "Cristiano Ronaldo",
                },
                thumbnail: {
                    url: "attachment://cr7.jpg"
                }
            });
            
            const attachment = new AttachmentBuilder("./assets/images/cr7.jpg", { name: "cr7.jpg" });
            await interaction.followUp({ embeds: [embed], files: [attachment] });
        }
    }
});