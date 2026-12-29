package io.fusionauth.quickstart;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;

import net.openid.appauth.AppAuthConfiguration;
import net.openid.appauth.AuthState;
import net.openid.appauth.AuthorizationService;
import net.openid.appauth.AuthorizationServiceConfiguration;

import org.json.JSONException;

import java.net.HttpURLConnection;
import java.net.URL;

final class Auth {

    // The Android emulator reaches your computer's localhost at 10.0.2.2
    static final String FUSIONAUTH_URL = "http://10.0.2.2:9011";
    static final String CLIENT_ID = "e9fdb985-9173-4e01-9d73-ac2d60d1dc8e";
    static final Uri REDIRECT_URI = Uri.parse("io.fusionauth.quickstart:/oauth2redirect");

    static final AuthorizationServiceConfiguration CONFIG = new AuthorizationServiceConfiguration(
            Uri.parse(FUSIONAUTH_URL + "/oauth2/authorize"),
            Uri.parse(FUSIONAUTH_URL + "/oauth2/token"),
            null,
            Uri.parse(FUSIONAUTH_URL + "/oauth2/logout"));

    static AuthorizationService createService(Context context) {
        // AppAuth requires HTTPS by default. Allow HTTP for the local FusionAuth only.
        AppAuthConfiguration appAuthConfig = new AppAuthConfiguration.Builder()
                .setConnectionBuilder(uri -> (HttpURLConnection) new URL(uri.toString()).openConnection())
                .setSkipIssuerHttpsCheck(true)
                .build();
        return new AuthorizationService(context, appAuthConfig);
    }

    static AuthState load(Context context) {
        String json = prefs(context).getString("state", null);
        if (json == null) {
            return new AuthState(CONFIG);
        }
        try {
            return AuthState.jsonDeserialize(json);
        } catch (JSONException e) {
            return new AuthState(CONFIG);
        }
    }

    static void save(Context context, AuthState state) {
        prefs(context).edit().putString("state", state.jsonSerializeString()).apply();
    }

    static void clear(Context context) {
        prefs(context).edit().remove("state").apply();
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("auth", Context.MODE_PRIVATE);
    }
}
