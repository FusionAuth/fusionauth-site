package io.fusionauth.quickstart;

import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.EditText;
import android.widget.TextView;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;

import net.openid.appauth.AuthState;
import net.openid.appauth.AuthorizationService;
import net.openid.appauth.EndSessionRequest;
import net.openid.appauth.IdToken;

public class AccountActivity extends AppCompatActivity {

    private AuthorizationService authService;
    private AuthState state;

    private final ActivityResultLauncher<Intent> logoutLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), result -> showHome());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Send users who aren't logged in back to the home screen
        state = Auth.load(this);
        if (!state.isAuthorized()) {
            showHome();
            return;
        }

        setContentView(R.layout.activity_account);
        authService = Auth.createService(this);

        IdToken idToken = state.getParsedIdToken();
        String email = (String) idToken.additionalClaims.get("email");
        ((TextView) findViewById(R.id.email)).setText(email);

        // The subject is the user's FusionAuth Id, so each user gets their own note
        String noteKey = "note-" + idToken.subject;
        SharedPreferences notes = getSharedPreferences("notes", MODE_PRIVATE);
        Object firstName = idToken.additionalClaims.get("given_name");
        String greeting = "Hello " + (firstName != null ? firstName : email) + "! This note is yours alone.";

        EditText noteField = findViewById(R.id.note);
        noteField.setText(notes.getString(noteKey, greeting));
        TextView savedLabel = findViewById(R.id.saved);

        findViewById(R.id.save_button).setOnClickListener(view -> {
            notes.edit().putString(noteKey, noteField.getText().toString()).apply();
            savedLabel.setVisibility(View.VISIBLE);
        });

        findViewById(R.id.logout_button).setOnClickListener(view -> startLogout());
    }

    private void startLogout() {
        EndSessionRequest request = new EndSessionRequest.Builder(Auth.CONFIG)
                .setIdTokenHint(state.getIdToken())
                .setPostLogoutRedirectUri(Auth.REDIRECT_URI)
                .build();
        Auth.clear(this);
        logoutLauncher.launch(authService.getEndSessionRequestIntent(request));
    }

    private void showHome() {
        startActivity(new Intent(this, MainActivity.class));
        finish();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (authService != null) {
            authService.dispose();
        }
    }
}
