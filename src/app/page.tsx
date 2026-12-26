import styles from "./localSetup.module.css";

const clientConfig = JSON.stringify({
  mcpServers: { journey: { command: "journey-mcp" } },
}, null, 2);

export default function Home() {
  return (
    <div className={styles.container}>
      <header className={styles.intro}>
        <h1>Manage your roadmap with Journey</h1>
        <p>Connect Journey to a local MCP client to view your roadmap, add goals, and update progress.</p>
        <p className={styles.notice}>The browser editor is not available in this build. This page does not read or change your roadmap files.</p>
      </header>
      <section id="local-setup" className={styles.setup} aria-labelledby="setup-title">
        <h2 id="setup-title">Connect a local MCP client</h2>
        <p>For a client that supports <code>mcpServers</code>, add this example to its MCP settings:</p>
        <pre className={styles.example}><code>{clientConfig}</code></pre>
        <p>Make sure <code>journey-mcp</code> is on your client&apos;s PATH. The client starts it as a local stdio server, not as an interactive shell command.</p>
        <ul className={styles.tools}>
          <li><code>get_roadmap</code> reads the selected roadmap.</li>
          <li><code>add_goal</code> adds a goal to an existing layer.</li>
          <li><code>update_item_status</code> updates an existing item&apos;s status.</li>
        </ul>
        <p>The default data directory is <code>~/.journey/data</code>. To use a different directory, set <code>JOURNEY_DATA_PATH</code> in the MCP client&apos;s server environment. Keep one writer per directory.</p>
      </section>
    </div>
  );
}
