/**
 * Server Administration RPC Interface
 *
 * These endpoints provide access to server status, data tracking, and administrative requests.
 *
 * @see https://moonraker.readthedocs.io/en/latest/external_api/server/
 */
export interface ServerRPC {
    /**
     * Read an item from the Moonraker database. Without a key the whole namespace is returned.
     */
    'server.database.get_item': (params: { namespace: string; key?: string }) => Promise<{
        namespace: string
        key: string | null
        value: unknown
    }>

    /**
     * Store a value in the Moonraker database. The reply is sent once the value is stored.
     */
    'server.database.post_item': (params: { namespace: string; key: string; value: unknown }) => Promise<unknown>

    /**
     * Remove a key from the Moonraker database. The reply is sent once the key is removed.
     */
    'server.database.delete_item': (params: { namespace: string; key: string }) => Promise<unknown>

    /**
     * Identify the client connection to Moonraker.
     * This should be called immediately after the websocket connection is established.
     */
    'server.connection.identify': (params: {
        /** The name of your client (e.g., 'Mainsail', 'Fluidd', 'KlipperScreen') */
        client_name: string
        /** The current version of the connected client */
        version: string
        /** Application type */
        type: 'web' | 'mobile' | 'desktop' | 'display' | 'bot' | 'agent' | 'other'
        /** The URL for your client's homepage */
        url: string
        /** Optional JWT for user authentication */
        access_token?: string
        /** Optional system API key for clients without user authentication */
        api_key?: string
    }) => Promise<{
        /** The connection's unique identifier */
        connection_id: number
    }>
}
