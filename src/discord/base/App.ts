import { CacheType, Client, type ClientOptions, version as djsVersion, PermissionResolvable } from "discord.js";
import { Command, Event, Responder, ResponderType, type ResponderInteraction } from "#base";
import { CustomItents, CustomPartials, spaceBuilder } from "@magicyan/discord";
import { log, onError } from "#settings";
import glob from "fast-glob";
import ck from "chalk";

interface BootstrapAppOptions extends Partial<ClientOptions> {
    /** Application entry point directory */
    workdir: string;
    /** Commands options */
	commands?: {
		/** Register commands in guilds */
		guilds?: string[]
		/** Globally sets default permissions for commands if they are not set */
		defaultMemberPermissions?: PermissionResolvable[]
	},
    /** Responders options */
	responders?: {
        onNotFound?(interaction: ResponderInteraction<ResponderType, CacheType>): void
	},
	/**
	 * A list of paths that will be imported to load the project's structure classes
	 *
	 * The paths are relative to the **workdir** folder
	 */
    directories?: string[];
    /** Send load logs in terminal */
    loadLogs?: boolean;
    /** Run before load directories */
    beforeLoad?(client: Client): void | Promise<void>
    /** Run when client is ready */
    whenReady?(client: Client<true>): void;
}
export async function bootstrapApp<O extends BootstrapAppOptions>(options: O): Promise<Client> {
    if (options.responders){
        Responder.setup({
            onNotFound: options.responders.onNotFound
        });
    }
    const client = createClient(process.env.BOT_TOKEN, options);
    process.on("uncaughtException", err => reportError(err, client));
    process.on("unhandledRejection", err => reportError(err, client));
    await options.beforeLoad?.(client);
    await loadDirectories(options);

    console.log();
    log.success(spaceBuilder("📦",
        `${ck.hex("#5865F2").underline("discord.js")} ${ck.yellow(djsVersion)}`,
        "/",
        `${ck.hex("#68a063").underline("NodeJs")} ${ck.yellow(process.versions.node)}`,
    ));

    Event.register(client);
    await client.login();
    return client;
}
type LoadDirsOptions = Pick<BootstrapAppOptions, "workdir" | "directories" | "loadLogs">;
async function loadDirectories(options: LoadDirsOptions) {
    const { workdir, directories=[], loadLogs=true } = options;
    const pattern: string = "**/*.{ts,js,tsx,jsx}";
    const patterns: string[] = [
        `!./discord/base/*`, `./discord/${pattern}`,
        directories.map(p => p.replaceAll("\\", "/")).map(p => `./${p}/${pattern}`)
    ].flat();

    const paths: string[] = await glob(patterns, { absolute: true, cwd: workdir });
    await Promise.all(paths.map(path => import(`file://${path}`)));

    if (loadLogs??true){
        Command.loadLogs(); Event.loadLogs(); Responder.loadLogs();
    }
}
function createClient(token: string, options: BootstrapAppOptions): Client {
    const client = new Client(Object.assign(options, {
        intents: options.intents ?? CustomItents.All,
        partials: options.partials ?? CustomPartials.All,
        failIfNotExists: options.failIfNotExists ?? false
    }));
    client.token=token;



    client.once("ready", async (client) => {
        const messages: string[] = [];
        const addMessage = (text: string) => messages.push(text);
        await client.guilds.fetch().catch(() => null);

        const defaultMemberPermissions = options.commands?.defaultMemberPermissions;

        if (options.commands?.guilds){
            const guilds = client.guilds.cache.filter(
                ({ id }) => options?.commands?.guilds?.includes(id)
            );
            await Command.register({ addMessage, client, defaultMemberPermissions, guilds });
        } else {
            await Command.register({ addMessage, client, defaultMemberPermissions });
        }
        log.log(ck.greenBright(`➝ Online as ${ck.hex("#57F287").underline(client.user.username)}`));
        for(const message of messages) log.log(ck.green(` ${message}`));


        options.whenReady?.(client);
    });
    client.on("interactionCreate", async (interaction) => {
        try {
            if (interaction.isAutocomplete()) await Command.onAutocomplete(interaction);
            else if (interaction.isCommand()) await Command.onCommand(interaction);
            else await Responder.onInteraction(interaction);
        } catch (error) {
            reportError(error, client);
        }
    });
    return client;
}

function reportError(error: unknown, client: Client) {
    if (client.isReady()) void onError(error, client).catch(err => log.error(err));
    else log.error(error instanceof Error ? error.stack : String(error));
}
