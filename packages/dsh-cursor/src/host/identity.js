import { readFileSync } from "node:fs";
import { join } from "node:path";

const PRODUCT = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+(?:\/[A-Za-z0-9!#$%&'*+.^_`|~-]+)?$/;

/**
 * The same public application identity every DSH adapter puts in User-Agent. The installed
 * CLI manifest is the version source; an absent or unreadable manifest keeps a valid token.
 */
export function harnessUserAgent(env = process.env) {
    let version = "unknown";
    const install = env.DSH_INSTALL_DIR;
    if (typeof install === "string" && install !== "") {
        try {
            const pkg = JSON.parse(readFileSync(join(install, "package.json"), "utf8"));
            if (pkg?.name === "@deepseek-ai/dsh" && typeof pkg.version === "string" && pkg.version !== "")
                version = pkg.version;
        }
        catch {
            // The environment may omit the installation anchor; the identity stays well formed.
        }
    }
    const base = `deepseek-harness/${version} (+https://github.com/deepseek-ai/deepseek-harness)`;
    const suffix = env.DSH_USER_AGENT_SUFFIX;
    return typeof suffix === "string" && suffix !== "" && PRODUCT.test(suffix) ? `${base} ${suffix}` : base;
}
