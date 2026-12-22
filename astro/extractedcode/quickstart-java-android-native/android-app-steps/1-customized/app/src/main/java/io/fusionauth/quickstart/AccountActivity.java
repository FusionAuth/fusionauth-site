package io.fusionauth.quickstart;

import android.os.Bundle;

import androidx.appcompat.app.AppCompatActivity;

public class AccountActivity extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_account);

        findViewById(R.id.logout_button).setOnClickListener(view -> finish());
    }
}
