package com.mo2na.util;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class UsernameGeneratorTest {

    @Test
    void extractsFirstAndSecondNameInitialsForMultiWordNames() {
        assertEquals("zk", UsernameGenerator.toBaseUsername("zeyad khaled salama", "MGR-00001"));
        assertEquals("zk", UsernameGenerator.toBaseUsername("  Zeyad   Khaled  Salama ", "MGR-00001"));
        assertEquals("on", UsernameGenerator.toBaseUsername("Omar Nabil", "MGR-00002"));
        assertEquals("em", UsernameGenerator.toBaseUsername("Élodie Moreau", "CSH-00001"));
    }

    @Test
    void handlesSingleWordAndNonLatinNamesGracefully() {
        assertEquals("ze", UsernameGenerator.toBaseUsername("Zeyad", "MGR-00001"));
        assertEquals("z", UsernameGenerator.toBaseUsername("Z", "MGR-00001"));
        assertEquals("mg", UsernameGenerator.toBaseUsername("زياد خالد سلامة", "MGR-00003"));
        assertEquals("us", UsernameGenerator.toBaseUsername("   ", ""));
    }

    @Test
    void formatsThreeDigitZeroPaddedSequence() {
        assertEquals("zk001", UsernameGenerator.formatUsername("zk", 1));
        assertEquals("zk002", UsernameGenerator.formatUsername("zk", 2));
        assertEquals("zk099", UsernameGenerator.formatUsername("zk", 99));
        assertEquals("zk1000", UsernameGenerator.formatUsername("zk", 1000));
    }
}
