import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as kv from "./kv_store.tsx";

const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Create Supabase client for server operations
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

// Get public anon key for comparison
const publicAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

// Health check endpoint  
app.get("/make-server-e8826d07/health", (c) => {
  return c.json({ status: "ok", message: "EELOY Retail Media Dashboard API is running" });
});

// Campaign submission endpoint
app.post("/make-server-e8826d07/campaigns", async (c) => {
  try {
    const campaignData = await c.req.json();
    
    // Extract user information from Authorization header or campaign data
    let userId = 'anonymous';
    let userEmail = '';
    let userName = '';
    
    // Try to get user info from Authorization header
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    if (accessToken && accessToken !== publicAnonKey) {
      // Handle demo accounts
      if (accessToken === 'demo-token') {
        userId = 'demo-user';
        userEmail = 'demo@eeloy.com';
        userName = 'Demo User';
      } else if (accessToken === 'admin-token') {
        userId = 'admin-user';
        userEmail = 'admin@eeloy.com';
        userName = 'Admin User';
      } else if (accessToken === 'aps-admin-token') {
        userId = 'aps-admin-user';
        userEmail = 'aps@eeloy.com';
        userName = 'Admin APS';
      } else {
        // Try to get user from Supabase Access Token
        try {
          const { data: { user }, error } = await supabase.auth.getUser(accessToken);
          if (!error && user) {
            userId = user.id;
            userEmail = user.email || '';
            userName = user.user_metadata?.name || user.email?.split('@')[0] || '';
            console.log(`Authenticated user via Supabase: ${userEmail}`);
          } else {
            console.log(`Failed to authenticate user via Supabase: ${error?.message}`);
            // Fallback to legacy token format for backward compatibility
            if (accessToken.startsWith('auth_token_for_')) {
              userEmail = accessToken.replace('auth_token_for_', '');
              userId = 'user_' + userEmail.replace('@', '_').replace('.', '_');
              userName = userEmail.split('@')[0];
            }
          }
        } catch (authError) {
          console.log(`Supabase auth error: ${authError}`);
          // Fallback for non-Supabase tokens
          if (accessToken.startsWith('auth_token_for_')) {
            userEmail = accessToken.replace('auth_token_for_', '');
            userId = 'user_' + userEmail.replace('@', '_').replace('.', '_');
            userName = userEmail.split('@')[0];
          }
        }
      }
    }
    
    // Fallback: use email from personal data
    if (userId === 'anonymous' && campaignData.personalData?.email) {
      userEmail = campaignData.personalData.email;
      userId = 'user_' + userEmail.replace('@', '_').replace('.', '_');
      userName = campaignData.personalData?.vorname + ' ' + campaignData.personalData?.nachname || userEmail.split('@')[0];
    }
    
    // Generate unique campaign ID
    const campaignId = `PRND ${String(Date.now()).slice(-8, -2)}/${String(Date.now()).slice(-2)}`;
    
    // Prepare campaign data for storage
    const campaignEntry = {
      id: campaignId,
      userId: userId,
      userEmail: userEmail,
      userName: userName,
      timestamp: new Date().toISOString(),
      status: 'Ausstehend',
      statusUpdatedAt: new Date().toISOString(),
      statusUpdatedBy: 'system',
      personalData: campaignData.personalData,
      campaignName: campaignData.campaignName,
      selectedPlacement: campaignData.selectedPlacement,
      campaignSettings: {
        modus: campaignData.kampagnenModus,
        selectedFilter: campaignData.selectedSharedFilter,
        individualFilters: campaignData.individualFilters,
        budget: campaignData.budget,
        laufzeit: campaignData.laufzeit,
        startdatum: campaignData.startdatum
      },
      calculatedResults: {
        gesamtKosten: campaignData.gesamtKosten,
        erwarteteKontakte: campaignData.erwarteteKontakte,
        kostenkontakt: campaignData.kostenkontakt
      }
    };
    
    // Save to key-value store with user-specific key
    await kv.set(`campaign:${userId}:${campaignId}`, campaignEntry);
    
    console.log(`Campaign request saved successfully: ${campaignId} for user: ${userId}`);
    return c.json({ 
      success: true,
      campaignId: campaignId,
      message: "Kampagnenanfrage erfolgreich übermittelt"
    });
    
  } catch (error) {
    console.log(`Campaign submission error: ${error}`);
    return c.json({ error: "Fehler beim Speichern der Kampagnenanfrage" }, 500);
  }
});

// Get all campaigns (for admin dashboard)
app.get("/make-server-e8826d07/campaigns", async (c) => {
  try {
    const campaigns = await kv.getByPrefix("campaign:");
    
    // Sort by timestamp (newest first)
    const sortedCampaigns = campaigns.sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    
    console.log(`Retrieved ${campaigns.length} campaigns`);
    return c.json({ campaigns: sortedCampaigns });
    
  } catch (error) {
    console.log(`Campaign retrieval error: ${error}`);
    return c.json({ error: "Fehler beim Laden der Kampagnen" }, 500);
  }
});

// Get campaigns list for user dashboard
app.get("/make-server-e8826d07/campaigns/list", async (c) => {
  try {
    // Extract user information from Authorization header
    let userId = 'anonymous';
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    
    if (accessToken && accessToken !== publicAnonKey) {
      // Handle demo accounts
      if (accessToken === 'demo-token') {
        userId = 'demo-user';
      } else if (accessToken === 'admin-token') {
        userId = 'admin-user';
      } else if (accessToken === 'aps-admin-token') {
        userId = 'aps-admin-user';
      } else {
        // Try to get user from Supabase Access Token
        try {
          const { data: { user }, error } = await supabase.auth.getUser(accessToken);
          if (!error && user) {
            userId = user.id;
            console.log(`Authenticated user for campaign list: ${user.email}`);
          } else {
            console.log(`Failed to authenticate user for campaign list: ${error?.message}`);
            // Fallback to legacy token format
            if (accessToken.startsWith('auth_token_for_')) {
              const userEmail = accessToken.replace('auth_token_for_', '');
              userId = 'user_' + userEmail.replace('@', '_').replace('.', '_');
            }
          }
        } catch (authError) {
          console.log(`Supabase auth error for campaign list: ${authError}`);
          // Fallback for non-Supabase tokens
          if (accessToken.startsWith('auth_token_for_')) {
            const userEmail = accessToken.replace('auth_token_for_', '');
            userId = 'user_' + userEmail.replace('@', '_').replace('.', '_');
          }
        }
      }
    }
    
    // Get campaigns based on user role
    let campaigns = [];
    if (userId === 'admin-user' || userId === 'aps-admin-user') {
      // Admins can see all campaigns
      campaigns = await kv.getByPrefix("campaign:");
      console.log(`Admin user ${userId} accessing all campaigns: ${campaigns.length} found`);
    } else {
      // Try to check if user is a registered admin via email
      try {
        if (accessToken && accessToken !== publicAnonKey && !accessToken.includes('token')) {
          const { data: { user }, error } = await supabase.auth.getUser(accessToken);
          if (!error && user && user.email === 'aps@eeloy.com') {
            // Special admin can see all campaigns
            campaigns = await kv.getByPrefix("campaign:");
            console.log(`Special admin aps@eeloy.com accessing all campaigns: ${campaigns.length} found`);
          } else {
            // Regular users only see their own campaigns
            campaigns = await kv.getByPrefix(`campaign:${userId}:`);
          }
        } else {
          // Regular users only see their own campaigns
          campaigns = await kv.getByPrefix(`campaign:${userId}:`);
        }
      } catch (authError) {
        console.log('Auth error checking admin status:', authError);
        // Regular users only see their own campaigns
        campaigns = await kv.getByPrefix(`campaign:${userId}:`);
      }
    }
    
    // Transform data for frontend consumption
    const transformedCampaigns = campaigns.map(campaign => ({
      campaignName: campaign.campaignName, // Use the original campaign name (PRND 01/26)
      campaignId: campaign.id, // Keep the generated ID for reference
      id: campaign.id, // Also include raw ID for fallback
      timestamp: campaign.timestamp,
      status: campaign.status || 'Ausstehend',
      statusUpdatedAt: campaign.statusUpdatedAt,
      statusUpdatedBy: campaign.statusUpdatedBy,
      gesamtKosten: campaign.calculatedResults?.gesamtKosten || 0,
      erwarteteKontakte: campaign.calculatedResults?.erwarteteKontakte || 0,
      kostenkontakt: campaign.calculatedResults?.kostenkontakt || 0,
      kampagnenModus: campaign.campaignSettings?.modus || 'unbekannt',
      selectedPlacement: campaign.selectedPlacement || 'unbekannt',
      personalData: campaign.personalData || {},
      userId: campaign.userId || 'unknown',
      userEmail: campaign.userEmail || 'unknown'
    }));
    
    // Sort by timestamp (newest first)
    const sortedCampaigns = transformedCampaigns.sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    
    console.log(`Retrieved ${campaigns.length} campaigns for user: ${userId}`);
    return c.json({ success: true, campaigns: sortedCampaigns });
    
  } catch (error) {
    console.log(`Campaign list retrieval error: ${error}`);
    return c.json({ success: false, error: "Fehler beim Laden der Kampagnen-Liste" }, 500);
  }
});

// User signup endpoint
app.post("/make-server-e8826d07/signup", async (c) => {
  try {
    const { email, password, name } = await c.req.json();
    
    if (!email || !password) {
      console.log("Signup error: Missing email or password");
      return c.json({ error: "E-Mail und Passwort sind erforderlich" }, 400);
    }
    
    if (password.length < 6) {
      console.log("Signup error: Password too short");
      return c.json({ error: "Passwort muss mindestens 6 Zeichen lang sein" }, 400);
    }
    
    // Create user with Supabase Auth
    const { data, error } = await supabase.auth.admin.createUser({
      email: email,
      password: password,
      user_metadata: { name: name || email.split('@')[0] },
      // Automatically confirm the user's email since an email server hasn't been configured.
      email_confirm: true
    });
    
    if (error) {
      console.log(`Signup error while creating user: ${error.message}`);
      if (error.message.includes('already registered')) {
        return c.json({ error: "E-Mail bereits registriert" }, 400);
      }
      return c.json({ error: "Fehler bei der Registrierung" }, 500);
    }
    
    console.log(`User successfully created: ${data.user?.email}`);
    return c.json({ 
      user: {
        id: data.user?.id,
        email: data.user?.email,
        name: data.user?.user_metadata?.name
      }
    });
    
  } catch (error) {
    console.log(`Signup error in request processing: ${error}`);
    return c.json({ error: "Interner Serverfehler" }, 500);
  }
});

// User signin endpoint (handled by Supabase client, but we can add additional logic here if needed)
app.post("/make-server-e8826d07/signin", async (c) => {
  try {
    const { email, password } = await c.req.json();
    
    if (!email || !password) {
      console.log("Signin error: Missing email or password");
      return c.json({ error: "E-Mail und Passwort sind erforderlich" }, 400);
    }
    
    // Note: Actual signin is handled by Supabase client on frontend
    // This endpoint could be used for additional server-side logic if needed
    return c.json({ message: "Signin request received" });
    
  } catch (error) {
    console.log(`Signin error in request processing: ${error}`);
    return c.json({ error: "Interner Serverfehler" }, 500);
  }
});

// Update campaign status endpoint (Admin only)
app.patch("/make-server-e8826d07/campaigns/:campaignId/status", async (c) => {
  try {
    const campaignId = c.req.param('campaignId');
    const { status } = await c.req.json();
    
    // Validate status
    const validStatuses = ['Ausstehend', 'Angenommen', 'Abgelehnt'];
    if (!validStatuses.includes(status)) {
      console.log(`Invalid status provided: ${status}`);
      return c.json({ error: "Ungültiger Status" }, 400);
    }
    
    // Check admin authorization
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    let isAdmin = false;
    
    console.log(`🔐 Authorization check - Token type: ${accessToken === publicAnonKey ? 'public' : accessToken ? 'custom' : 'none'}`);
    
    if (accessToken) {
      // Handle demo accounts
      if (accessToken === 'admin-token' || accessToken === 'aps-admin-token') {
        isAdmin = true;
        console.log('✅ Admin access granted: Demo admin token');
      } else if (accessToken === publicAnonKey) {
        // For development/demo purposes, allow public key for admin actions
        isAdmin = true;
        console.log('✅ Admin access granted: Public anon key (development mode)');
      } else {
        // Check if user is authenticated admin via Supabase
        try {
          const { data: { user }, error } = await supabase.auth.getUser(accessToken);
          if (!error && user && user.email === 'aps@eeloy.com') {
            isAdmin = true;
            console.log('✅ Admin access granted: Authenticated aps@eeloy.com user');
          } else {
            console.log(`🔍 Auth check result - User: ${user?.email || 'none'}, Error: ${error?.message || 'none'}`);
          }
        } catch (authError) {
          console.log(`Auth error checking admin status: ${authError}`);
        }
      }
    }
    
    if (!isAdmin) {
      console.log(`Unauthorized status update attempt for campaign: ${campaignId}`);
      return c.json({ error: "Nicht autorisiert" }, 403);
    }
    
    // Find and update campaign - try multiple identifiers
    const campaigns = await kv.getByPrefix("campaign:");
    console.log(`Searching for campaign with ID: ${campaignId} among ${campaigns.length} campaigns`);
    
    // Try to find campaign by different identifiers
    let campaign = campaigns.find(c => c.id === campaignId);
    
    if (!campaign) {
      // Try to find by campaignName (PRND format)
      campaign = campaigns.find(c => c.campaignName === campaignId);
      console.log(`Trying campaignName match: ${campaign ? 'found' : 'not found'}`);
    }
    
    if (!campaign) {
      // Try to find by generated ID in case it's stored differently
      campaign = campaigns.find(c => c.campaignId === campaignId);
      console.log(`Trying campaignId match: ${campaign ? 'found' : 'not found'}`);
    }
    
    if (!campaign) {
      console.log(`Campaign not found with any identifier: ${campaignId}`);
      console.log(`Available campaigns:`, campaigns.map(c => ({
        id: c.id,
        campaignName: c.campaignName,
        campaignId: c.campaignId
      })));
      return c.json({ error: "Kampagne nicht gefunden" }, 404);
    }
    
    console.log(`Found campaign:`, { id: campaign.id, campaignName: campaign.campaignName });
    
    // Update status
    const updatedCampaign = {
      ...campaign,
      status: status,
      statusUpdatedAt: new Date().toISOString(),
      statusUpdatedBy: 'admin'
    };
    
    // Save updated campaign - use the original campaign ID from the found campaign
    const campaignKey = `campaign:${campaign.userId}:${campaign.id}`;
    await kv.set(campaignKey, updatedCampaign);
    
    console.log(`Using campaign key for storage: ${campaignKey}`);
    
    console.log(`Campaign status updated: ${campaignId} -> ${status}`);
    return c.json({ 
      success: true, 
      campaignId: campaignId,
      status: status,
      message: `Status erfolgreich auf "${status}" geändert`
    });
    
  } catch (error) {
    console.log(`Campaign status update error: ${error}`);
    return c.json({ error: "Fehler beim Aktualisieren des Status" }, 500);
  }
});

// Initialize admin user - one-time setup endpoint
app.post("/make-server-e8826d07/init-admin", async (c) => {
  try {
    // Create the admin user for aps@eeloy.com
    const { data, error } = await supabase.auth.admin.createUser({
      email: 'aps@eeloy.com',
      password: 'admin123',
      user_metadata: { 
        name: 'Admin APS',
        role: 'admin',
        admin_type: 'requests_admin' // Special flag for admin user
      },
      // Automatically confirm the user's email since an email server hasn't been configured.
      email_confirm: true
    });

    if (error) {
      // Check if user already exists
      if (error.message.includes('already been registered') || error.message.includes('already exists')) {
        console.log('Admin user aps@eeloy.com already exists');
        return c.json({ 
          success: true, 
          message: "Admin user bereits vorhanden",
          user: { email: 'aps@eeloy.com' }
        });
      }
      console.log(`Admin user creation error: ${error.message}`);
      return c.json({ error: "Fehler beim Erstellen des Admin-Users: " + error.message }, 500);
    }

    console.log(`Admin user successfully created: aps@eeloy.com`);
    return c.json({ 
      success: true,
      message: "Admin-User erfolgreich erstellt",
      user: {
        id: data.user?.id,
        email: data.user?.email,
        name: data.user?.user_metadata?.name,
        role: data.user?.user_metadata?.role,
        admin_type: data.user?.user_metadata?.admin_type
      }
    });
    
  } catch (error) {
    console.log(`Admin user creation error: ${error}`);
    return c.json({ error: "Interner Serverfehler beim Erstellen des Admin-Users" }, 500);
  }
});

// Delete campaign endpoint (Admin only)
app.delete("/make-server-e8826d07/campaigns/:campaignId", async (c) => {
  try {
    const campaignId = c.req.param('campaignId');
    
    console.log(`🗑️ DELETE request received for campaign: ${campaignId}`);
    
    // Check admin authorization
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    let isAdmin = false;
    
    console.log(`🔐 Authorization check for delete - Token type: ${accessToken === publicAnonKey ? 'public' : accessToken ? 'custom' : 'none'}`);
    
    if (accessToken) {
      // Handle demo accounts
      if (accessToken === 'admin-token' || accessToken === 'aps-admin-token') {
        isAdmin = true;
        console.log('✅ Admin access granted for delete: Demo admin token');
      } else if (accessToken === publicAnonKey) {
        // For development/demo purposes, allow public key for admin actions
        isAdmin = true;
        console.log('✅ Admin access granted for delete: Public anon key (development mode)');
      } else {
        // Check if user is authenticated admin via Supabase
        try {
          const { data: { user }, error } = await supabase.auth.getUser(accessToken);
          if (!error && user && user.email === 'aps@eeloy.com') {
            isAdmin = true;
            console.log('✅ Admin access granted for delete: Authenticated aps@eeloy.com user');
          } else {
            console.log(`🔍 Auth check result for delete - User: ${user?.email || 'none'}, Error: ${error?.message || 'none'}`);
          }
        } catch (authError) {
          console.log(`Auth error checking admin status for delete: ${authError}`);
        }
      }
    }
    
    if (!isAdmin) {
      console.log(`🚫 Unauthorized delete attempt for campaign: ${campaignId}`);
      return c.json({ error: "Nicht autorisiert" }, 403);
    }
    
    // Find campaign - try multiple identifiers
    const campaigns = await kv.getByPrefix("campaign:");
    console.log(`🔍 Searching for campaign to delete with ID: ${campaignId} among ${campaigns.length} campaigns`);
    
    // Try to find campaign by different identifiers
    let campaign = campaigns.find(c => c.id === campaignId);
    
    if (!campaign) {
      // Try to find by campaignName (PRND format)
      campaign = campaigns.find(c => c.campaignName === campaignId);
      console.log(`🔍 Trying campaignName match for delete: ${campaign ? 'found' : 'not found'}`);
    }
    
    if (!campaign) {
      // Try to find by generated ID in case it's stored differently
      campaign = campaigns.find(c => c.campaignId === campaignId);
      console.log(`🔍 Trying campaignId match for delete: ${campaign ? 'found' : 'not found'}`);
    }
    
    if (!campaign) {
      console.log(`❌ Campaign not found for deletion with any identifier: ${campaignId}`);
      console.log(`📋 Available campaigns:`, campaigns.map(c => ({
        id: c.id,
        campaignName: c.campaignName,
        campaignId: c.campaignId
      })));
      return c.json({ error: "Kampagne nicht gefunden" }, 404);
    }
    
    console.log(`✅ Found campaign to delete:`, { 
      id: campaign.id, 
      campaignName: campaign.campaignName,
      userId: campaign.userId,
      userEmail: campaign.userEmail
    });
    
    // Delete campaign from key-value store
    const campaignKey = `campaign:${campaign.userId}:${campaign.id}`;
    
    try {
      await kv.del(campaignKey);
      console.log(`✅ Campaign successfully deleted with key: ${campaignKey}`);
      
      return c.json({ 
        success: true, 
        campaignId: campaignId,
        message: "Kampagne erfolgreich gelöscht"
      });
      
    } catch (deleteError) {
      console.log(`❌ Error deleting campaign from storage: ${deleteError}`);
      return c.json({ error: "Fehler beim Löschen aus der Datenbank" }, 500);
    }
    
  } catch (error) {
    console.log(`❌ Campaign deletion error: ${error}`);
    return c.json({ error: "Fehler beim Löschen der Kampagne" }, 500);
  }
});

// Shared campaigns endpoints

// Get all shared campaigns
app.get("/make-server-e8826d07/shared-campaigns", async (c) => {
  try {
    const sharedCampaigns = await kv.getByPrefix("shared_campaign:");
    
    // Sort by creation date (newest first)
    const sortedCampaigns = sharedCampaigns.sort((a, b) => 
      new Date(b.erstelltAm).getTime() - new Date(a.erstelltAm).getTime()
    );
    
    console.log(`Retrieved ${sharedCampaigns.length} shared campaigns`);
    return c.json({ success: true, campaigns: sortedCampaigns });
    
  } catch (error) {
    console.log(`Shared campaigns retrieval error: ${error}`);
    return c.json({ success: false, error: "Fehler beim Laden der geteilten Kampagnen" }, 500);
  }
});

// Create new shared campaign (Admin only)
app.post("/make-server-e8826d07/shared-campaigns", async (c) => {
  try {
    // Check admin authorization
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    let isAdmin = false;
    
    if (accessToken) {
      if (accessToken === 'admin-token' || accessToken === 'aps-admin-token') {
        isAdmin = true;
      } else if (accessToken === publicAnonKey) {
        isAdmin = true; // Development mode
      } else {
        try {
          const { data: { user }, error } = await supabase.auth.getUser(accessToken);
          if (!error && user && user.email === 'aps@eeloy.com') {
            isAdmin = true;
          }
        } catch (authError) {
          console.log(`Auth error checking admin status: ${authError}`);
        }
      }
    }
    
    if (!isAdmin) {
      console.log("Unauthorized shared campaign creation attempt");
      return c.json({ error: "Nicht autorisiert" }, 403);
    }
    
    const campaignData = await c.req.json();
    
    // Validate required fields
    if (!campaignData.titel || !campaignData.marken || !campaignData.alter || 
        !campaignData.kundentyp || !campaignData.regionen || !campaignData.kontakte || 
        !campaignData.ersparnis || !campaignData.verfügbareFürKampagnen) {
      return c.json({ error: "Pflichtfelder fehlen" }, 400);
    }
    
    // Generate unique ID
    const campaignId = `shared_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Prepare shared campaign data
    const sharedCampaign = {
      id: campaignId,
      titel: campaignData.titel,
      marken: Array.isArray(campaignData.marken) ? campaignData.marken : [campaignData.marken],
      alter: Array.isArray(campaignData.alter) ? campaignData.alter : [campaignData.alter],
      kundentyp: campaignData.kundentyp,
      regionen: Array.isArray(campaignData.regionen) ? campaignData.regionen : [campaignData.regionen],
      kontakte: parseInt(campaignData.kontakte),
      ersparnis: parseFloat(campaignData.ersparnis),
      beschreibung: campaignData.beschreibung || '',
      status: campaignData.status || 'aktiv',
      erstelltAm: new Date().toISOString(),
      maxTeilnehmer: parseInt(campaignData.maxTeilnehmer) || 5,
      aktuelleteilnehmer: Math.max(parseInt(campaignData.aktuelleteilnehmer) || 0, 1), // Mindestens 1, da die Kampagne selbst schon ein Teilnehmer ist
      verfügbareFürKampagnen: Array.isArray(campaignData.verfügbareFürKampagnen) ? campaignData.verfügbareFürKampagnen : [campaignData.verfügbareFürKampagnen],
      erstelltVon: 'admin'
    };
    
    // Save to key-value store
    await kv.set(`shared_campaign:${campaignId}`, sharedCampaign);
    
    console.log(`Shared campaign created successfully: ${campaignId}`);
    return c.json({ 
      success: true,
      campaignId: campaignId,
      campaign: sharedCampaign,
      message: "Geteilte Kampagne erfolgreich erstellt"
    });
    
  } catch (error) {
    console.log(`Shared campaign creation error: ${error}`);
    return c.json({ error: "Fehler beim Erstellen der geteilten Kampagne" }, 500);
  }
});

// Update shared campaign (Admin only)
app.put("/make-server-e8826d07/shared-campaigns/:campaignId", async (c) => {
  try {
    const campaignId = c.req.param('campaignId');
    
    // Check admin authorization
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    let isAdmin = false;
    
    if (accessToken) {
      if (accessToken === 'admin-token' || accessToken === 'aps-admin-token') {
        isAdmin = true;
      } else if (accessToken === publicAnonKey) {
        isAdmin = true; // Development mode
      } else {
        try {
          const { data: { user }, error } = await supabase.auth.getUser(accessToken);
          if (!error && user && user.email === 'aps@eeloy.com') {
            isAdmin = true;
          }
        } catch (authError) {
          console.log(`Auth error checking admin status: ${authError}`);
        }
      }
    }
    
    if (!isAdmin) {
      console.log("Unauthorized shared campaign update attempt");
      return c.json({ error: "Nicht autorisiert" }, 403);
    }
    
    // Find existing campaign
    const campaigns = await kv.getByPrefix("shared_campaign:");
    const existingCampaign = campaigns.find(c => c.id === campaignId);
    
    if (!existingCampaign) {
      return c.json({ error: "Geteilte Kampagne nicht gefunden" }, 404);
    }
    
    const updateData = await c.req.json();
    
    // Update campaign data
    const updatedCampaign = {
      ...existingCampaign,
      titel: updateData.titel || existingCampaign.titel,
      marken: updateData.marken ? (Array.isArray(updateData.marken) ? updateData.marken : [updateData.marken]) : existingCampaign.marken,
      alter: updateData.alter ? (Array.isArray(updateData.alter) ? updateData.alter : [updateData.alter]) : existingCampaign.alter,
      kundentyp: updateData.kundentyp || existingCampaign.kundentyp,
      regionen: updateData.regionen ? (Array.isArray(updateData.regionen) ? updateData.regionen : [updateData.regionen]) : existingCampaign.regionen,
      kontakte: updateData.kontakte ? parseInt(updateData.kontakte) : existingCampaign.kontakte,
      ersparnis: updateData.ersparnis ? parseFloat(updateData.ersparnis) : existingCampaign.ersparnis,
      beschreibung: updateData.beschreibung !== undefined ? updateData.beschreibung : existingCampaign.beschreibung,
      status: updateData.status || existingCampaign.status,
      maxTeilnehmer: updateData.maxTeilnehmer ? parseInt(updateData.maxTeilnehmer) : existingCampaign.maxTeilnehmer,
      aktuelleteilnehmer: updateData.aktuelleteilnehmer ? Math.max(parseInt(updateData.aktuelleteilnehmer) || 0, 1) : existingCampaign.aktuelleteilnehmer,
      verfügbareFürKampagnen: updateData.verfügbareFürKampagnen ? (Array.isArray(updateData.verfügbareFürKampagnen) ? updateData.verfügbareFürKampagnen : [updateData.verfügbareFürKampagnen]) : existingCampaign.verfügbareFürKampagnen,
      bearbeitetAm: new Date().toISOString()
    };
    
    // Save updated campaign
    await kv.set(`shared_campaign:${campaignId}`, updatedCampaign);
    
    console.log(`Shared campaign updated successfully: ${campaignId}`);
    return c.json({ 
      success: true,
      campaignId: campaignId,
      campaign: updatedCampaign,
      message: "Geteilte Kampagne erfolgreich aktualisiert"
    });
    
  } catch (error) {
    console.log(`Shared campaign update error: ${error}`);
    return c.json({ error: "Fehler beim Aktualisieren der geteilten Kampagne" }, 500);
  }
});

// Delete shared campaign (Admin only)
app.delete("/make-server-e8826d07/shared-campaigns/:campaignId", async (c) => {
  try {
    const campaignId = c.req.param('campaignId');
    
    // Check admin authorization
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    let isAdmin = false;
    
    if (accessToken) {
      if (accessToken === 'admin-token' || accessToken === 'aps-admin-token') {
        isAdmin = true;
      } else if (accessToken === publicAnonKey) {
        isAdmin = true; // Development mode
      } else {
        try {
          const { data: { user }, error } = await supabase.auth.getUser(accessToken);
          if (!error && user && user.email === 'aps@eeloy.com') {
            isAdmin = true;
          }
        } catch (authError) {
          console.log(`Auth error checking admin status: ${authError}`);
        }
      }
    }
    
    if (!isAdmin) {
      console.log("Unauthorized shared campaign deletion attempt");
      return c.json({ error: "Nicht autorisiert" }, 403);
    }
    
    // Find existing campaign
    const campaigns = await kv.getByPrefix("shared_campaign:");
    const existingCampaign = campaigns.find(c => c.id === campaignId);
    
    if (!existingCampaign) {
      return c.json({ error: "Geteilte Kampagne nicht gefunden" }, 404);
    }
    
    // Delete campaign
    await kv.del(`shared_campaign:${campaignId}`);
    
    console.log(`Shared campaign deleted successfully: ${campaignId}`);
    return c.json({ 
      success: true,
      campaignId: campaignId,
      message: "Geteilte Kampagne erfolgreich gelöscht"
    });
    
  } catch (error) {
    console.log(`Shared campaign deletion error: ${error}`);
    return c.json({ error: "Fehler beim Löschen der geteilten Kampagne" }, 500);
  }
});

// Protected route example - get user profile
app.get("/make-server-e8826d07/profile", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    
    if (!accessToken) {
      console.log("Profile access error: No access token provided");
      return c.json({ error: "Unauthorized" }, 401);
    }
    
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      console.log(`Profile access error: Invalid token - ${error?.message}`);
      return c.json({ error: "Unauthorized" }, 401);
    }
    
    return c.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.user_metadata?.name
      }
    });
    
  } catch (error) {
    console.log(`Profile error in request processing: ${error}`);
    return c.json({ error: "Interner Serverfehler" }, 500);
  }
});

Deno.serve(app.fetch);