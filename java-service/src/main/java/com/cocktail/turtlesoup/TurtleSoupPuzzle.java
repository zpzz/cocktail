package com.cocktail.turtlesoup;

import java.util.List;

record TurtleSoupPuzzle(
        String id,
        String title,
        String difficulty,
        String surface,
        String bottom,
        List<String> hints
) {
}
